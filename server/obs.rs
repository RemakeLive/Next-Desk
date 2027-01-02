#[cfg(target_os = "linux")]
mod preview;
#[cfg(target_os = "linux")]
pub(crate) mod rtc;
mod schema;
#[cfg(test)]
pub(crate) mod tests;

use base64::{Engine, engine::general_purpose::STANDARD};
use futures_util::{FutureExt, SinkExt, StreamExt};
use schema::{INVENTORY, Request};
use serde::Deserialize;
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{
    collections::{HashSet, VecDeque},
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, Ordering},
    },
    time::{Duration, Instant},
};
use tokio::{
    net::TcpStream,
    sync::{mpsc, oneshot, watch},
};
use tokio_tungstenite::{
    MaybeTlsStream, WebSocketStream, connect_async_with_config,
    tungstenite::{Message, protocol::WebSocketConfig},
};

const DEADLINE: Duration = Duration::from_secs(5);
const MAX_BATCH: usize = 16;
const MAX_EVENTS: usize = 96;

#[derive(Debug)]
pub enum Error {
    Disabled,
    Busy,
    Offline,
    Authentication,
    Protocol,
    Unavailable,
    Transitioning,
    StaleCollection,
    Restricted,
    RevokedWrite,
    Invalid(String),
    Rejected(i64),
    Uncertain,
}

impl Error {
    pub fn status(&self) -> axum::http::StatusCode {
        use axum::http::StatusCode as Status;
        match self {
            Self::Invalid(_) => Status::BAD_REQUEST,
            Self::Restricted | Self::RevokedWrite => Status::FORBIDDEN,
            Self::Unavailable => Status::NOT_IMPLEMENTED,
            Self::Busy => Status::TOO_MANY_REQUESTS,
            Self::Rejected(_) | Self::Uncertain | Self::Transitioning | Self::StaleCollection => {
                Status::CONFLICT
            }
            _ => Status::SERVICE_UNAVAILABLE,
        }
    }

    pub fn message(&self) -> &str {
        match self {
            Self::Disabled => "Set NEXT_DESK_OBS_PORT on the host to enable OBS.",
            Self::Busy => "OBS is busy. Try again shortly.",
            Self::Offline => "OBS is offline. Check its local WebSocket server.",
            Self::Authentication => "OBS authentication failed. Check the host configuration.",
            Self::Protocol => "OBS returned an invalid protocol message.",
            Self::Unavailable => "This operation is unavailable on the connected OBS version.",
            Self::Transitioning => "OBS is changing scene collections. Wait for it to finish.",
            Self::StaleCollection => {
                "The OBS connection or scene collection changed. Refresh the controls before trying again."
            }
            Self::Restricted => "This OBS operation is restricted.",
            Self::Invalid(message) => message,
            Self::Rejected(_) => "OBS rejected the operation.",
            Self::Uncertain | Self::RevokedWrite => {
                "The operation may have completed. Check OBS before trying again."
            }
        }
    }

    pub fn json(&self) -> Value {
        json!({
            "error": self.message(),
            "obsCode": match self { Self::Rejected(code) => Some(*code), _ => None },
            "uncertain": matches!(self, Self::Uncertain | Self::RevokedWrite),
            "transitioning": matches!(self, Self::Transitioning),
        })
    }
}

#[derive(Clone)]
pub enum Access {
    Owner,
    Paired {
        scopes: Arc<[String]>,
        expires: Instant,
        revoked: watch::Receiver<bool>,
    },
}

impl Access {
    pub fn permits(&self, scope: &str) -> bool {
        scope != "blocked"
            && match self {
                Self::Owner => true,
                Self::Paired { scopes, .. } => {
                    scope != "owner" && self.active() && scopes.iter().any(|item| item == scope)
                }
            }
    }

    pub fn active(&self) -> bool {
        match self {
            Self::Owner => true,
            Self::Paired {
                expires, revoked, ..
            } => Instant::now() < *expires && revoked.has_changed().is_ok() && !*revoked.borrow(),
        }
    }

    pub(crate) async fn invalidated(&mut self) {
        match self {
            Self::Owner => std::future::pending().await,
            Self::Paired {
                expires, revoked, ..
            } => {
                if *revoked.borrow() {
                    return;
                }
                tokio::select! {
                    _ = tokio::time::sleep_until((*expires).into()) => {},
                    _ = revoked.changed() => {},
                }
            }
        }
    }
}

pub fn parse_scopes(value: &Value) -> Result<Arc<[String]>, Error> {
    if value.is_null() {
        return Ok(Arc::from([]));
    }
    let values = value
        .as_array()
        .ok_or_else(|| Error::Invalid("Expected OBS permission scopes.".into()))?;
    if values.len() > INVENTORY.scopes.len() {
        return Err(Error::Invalid("Too many OBS permission scopes.".into()));
    }
    let mut scopes = Vec::new();
    for scope in values {
        let name = scope
            .as_str()
            .filter(|s| INVENTORY.scopes.iter().any(|known| known == s))
            .ok_or_else(|| Error::Invalid("Unknown OBS permission scope.".into()))?;
        if !scopes.iter().any(|s| s == name) {
            scopes.push(name.into());
        }
    }
    Ok(scopes.into())
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Call {
    pub operation: String,
    #[serde(default = "empty")]
    pub args: Value,
}

fn empty() -> Value {
    json!({})
}

#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "lowercase", deny_unknown_fields)]
pub enum Command {
    #[cfg(target_os = "linux")]
    PreviewStart {
        #[serde(rename = "collectionEpoch")]
        collection_epoch: u64,
    },
    #[cfg(target_os = "linux")]
    PreviewFrame {
        session: String,
    },
    #[cfg(target_os = "linux")]
    PreviewStop {
        session: String,
    },
    Inventory,
    Call {
        #[serde(rename = "collectionEpoch")]
        collection_epoch: Option<u64>,
        operation: String,
        #[serde(default = "empty")]
        args: Value,
    },
    Batch {
        #[serde(rename = "collectionEpoch")]
        collection_epoch: Option<u64>,
        calls: Vec<Call>,
    },
    Events {
        #[serde(default)]
        after: u64,
        #[serde(default, rename = "waitMs")]
        wait_ms: u16,
    },
}

struct Checked {
    request: &'static Request,
    args: Value,
}

fn check(access: &Access, call: Call) -> Result<Checked, Error> {
    let request = schema::request(&call.operation).ok_or(Error::Unavailable)?;
    if !access.permits(&request.scope) {
        return Err(Error::Restricted);
    }
    let mut args = call.args;
    request.validate(&mut args)?;
    Ok(Checked { request, args })
}

pub fn allowed(rpc: &Value) -> bool {
    matches!(
        rpc.as_str(),
        Some(
            "SetCurrentProgramScene"
                | "TriggerHotkeyByName"
                | "StartRecord"
                | "StopRecord"
                | "ToggleRecord"
                | "PauseRecord"
                | "ResumeRecord"
                | "ToggleRecordPause"
                | "StartStream"
                | "StopStream"
                | "ToggleStream"
                | "StartVirtualCam"
                | "StopVirtualCam"
                | "ToggleVirtualCam"
        )
    )
}

#[derive(Default)]
struct State {
    changed: Arc<tokio::sync::Notify>,
    connected: bool,
    transitioning: bool,
    collection_epoch: u64,
    version: String,
    obs_version: String,
    requests: HashSet<String>,
    formats: Vec<String>,
    sequence: u64,
    events: VecDeque<(u64, &'static schema::Event, Value)>,
    meters: Option<(u64, Value)>,
    last_meters: Option<Instant>,
}

impl State {
    fn clear(&mut self) {
        // A collection switch or restart while offline is invisible to this
        // socket. Invalidate exactly once, even if both read and job cleanup run.
        if self.connected {
            self.collection_epoch += 1;
        }
        self.changed.notify_waiters();
        self.connected = false;
        self.version.clear();
        self.obs_version.clear();
        self.requests.clear();
        self.formats.clear();
        self.events.clear();
        self.meters = None;
        self.last_meters = None;
    }

    fn record(&mut self, body: Value) {
        let Some(event) = body["eventType"].as_str().and_then(schema::event) else {
            return;
        };
        if event.scope == "blocked" {
            return;
        }
        if matches!(
            event.name.as_str(),
            "CurrentSceneCollectionChanging" | "CurrentSceneCollectionChanged"
        ) {
            self.transitioning = event.name == "CurrentSceneCollectionChanging";
            self.collection_epoch += 1;
            self.requests.clear();
            self.meters = None;
            self.last_meters = None;
        }
        let now = Instant::now();
        let meter = event.name == "InputVolumeMeters";
        if meter && self.transitioning {
            return;
        }
        if meter
            && self
                .last_meters
                .is_some_and(|last| now.duration_since(last) < Duration::from_millis(100))
        {
            return;
        }
        let data = schema::project(&event.output, body["eventData"].clone(), false);
        if data.to_string().len() > 48 * 1024 {
            return;
        }
        self.sequence += 1;
        if meter {
            self.last_meters = Some(now);
            self.meters = Some((self.sequence, data));
        } else {
            if self.events.len() == MAX_EVENTS {
                self.events.pop_front();
            }
            self.events.push_back((self.sequence, event, data));
            self.changed.notify_waiters();
        }
    }

    fn describe(&self, access: &Access, configured: bool) -> Value {
        let operations: Vec<_> = INVENTORY.requests.iter().map(|r| {
            let permitted = access.permits(&r.scope);
            json!({"name":r.name, "category":r.category, "since":r.since,
                "scope":r.scope, "reason":r.reason, "deprecated":r.deprecated, "compatibility":r.compatibility,
                "input":r.input, "output":r.output, "permitted":permitted,
                "available":self.connected && !self.transitioning && permitted && self.requests.contains(&r.name)})
        }).collect();
        let events: Vec<_> = INVENTORY
            .events
            .iter()
            .map(|e| {
                json!({"name":e.name,"category":e.category,"since":e.since,"scope":e.scope,
                "output":e.output,"permitted":access.permits(&e.scope)})
            })
            .collect();
        json!({"revision":INVENTORY.revision, "configured":configured, "connected":self.connected,
            "transitioning":self.transitioning,"capabilitiesStale":self.requests.is_empty(),"collectionEpoch":self.collection_epoch,
            "obsVersion":self.obs_version,"webSocketVersion":self.version,
            "imageFormats":self.formats,"operations":operations,"events":events,
            "scopes":INVENTORY.scopes,"cursor":self.sequence})
    }

    fn poll(&self, access: &Access, after: u64) -> Value {
        let events: Vec<_> = self
            .events
            .iter()
            .filter(|(seq, event, _)| *seq > after && access.permits(&event.scope))
            .map(|(seq, event, data)| json!({"id":seq, "type":event.name, "data":data}))
            .collect();
        let meters = self
            .meters
            .as_ref()
            .filter(|(seq, _)| *seq > after && access.permits("read"))
            .map(|(_, data)| data);
        json!({"connected":self.connected,"cursor":self.sequence,"events":events,"meters":meters,
            "transitioning":self.transitioning,"capabilitiesStale":self.requests.is_empty(),"collectionEpoch":self.collection_epoch,
            "gap":after > self.sequence || self.events.len() == MAX_EVENTS &&
                self.events.front().is_some_and(|(first, _, _)| after.saturating_add(1) < *first)})
    }
}

type Socket = WebSocketStream<MaybeTlsStream<TcpStream>>;

pub struct Client {
    subscriptions: tokio::sync::Semaphore,
    #[cfg(target_os = "linux")]
    preview: preview::Preview,
    jobs: Option<mpsc::Sender<Job>>,
    state: Arc<Mutex<State>>,
    shutdown: watch::Sender<bool>,
}

struct Job {
    access: Access,
    command: JobType,
    write_started: Arc<AtomicBool>,
    reply: oneshot::Sender<Result<Value, Error>>,
}
enum JobType {
    Ensure,
    Calls(Vec<Checked>, bool, u64),
}

impl Client {
    // Cancel pending work (including the owner and CLI) and close the socket.
    // A re-enabled plugin starts with a fresh client, queue and event history.
    pub fn disable(&self) {
        self.shutdown.send_replace(true);
    }

    pub fn active(&self) -> bool {
        !*self.shutdown.borrow()
    }

    pub fn configured(&self) -> bool {
        self.jobs.is_some()
    }

    pub fn from_env() -> Self {
        let port = std::env::var("NEXT_DESK_OBS_PORT")
            .ok()
            .and_then(|s| s.parse().ok())
            .filter(|p| *p != 0);
        let client = Self::new(port, std::env::var("NEXT_DESK_OBS_PASSWORD").ok());
        #[cfg(target_os = "linux")]
        let client = Self {
            preview: preview::Preview::from_env(),
            ..client
        };
        client
    }

    pub(crate) fn new(port: Option<u16>, password: Option<String>) -> Self {
        let state = Arc::new(Mutex::new(State::default()));
        let (shutdown, mut disabled) = watch::channel(false);
        let jobs = port.map(|port| {
            let (tx, rx) = mpsc::channel(8);
            let worker = Worker {
                port,
                password,
                socket: None,
                state: state.clone(),
                disabled: disabled.clone(),
                sequence: 0,
                last_screenshot: None,
            };
            tokio::spawn(async move {
                tokio::select! {
                    biased;
                    _ = disabled.changed() => {},
                    _ = worker.run(rx) => {},
                }
            });
            tx
        });
        Self {
            #[cfg(target_os = "linux")]
            preview: preview::Preview::default(),
            subscriptions: tokio::sync::Semaphore::new(32),
            jobs,
            state,
            shutdown,
        }
    }

    async fn submit(
        &self,
        access: &Access,
        command: JobType,
        write_started: &Arc<AtomicBool>,
    ) -> Result<Value, Error> {
        let (reply, result) = oneshot::channel();
        self.jobs
            .as_ref()
            .ok_or(Error::Disabled)?
            .try_send(Job {
                access: access.clone(),
                command,
                write_started: write_started.clone(),
                reply,
            })
            .map_err(|e| match e {
                mpsc::error::TrySendError::Full(_) => Error::Busy,
                mpsc::error::TrySendError::Closed(_) => Error::Offline,
            })?;
        result.await.map_err(|_| Error::Offline)?
    }

    fn dispatch_epoch(&self, observed: Option<u64>) -> Result<u64, Error> {
        let state = self.state.lock().unwrap();
        if state.transitioning {
            Err(Error::Transitioning)
        } else if observed.is_some_and(|epoch| epoch != state.collection_epoch) {
            Err(Error::StaleCollection)
        } else {
            Ok(state.collection_epoch)
        }
    }

    pub async fn command(&self, access: Access, command: Command) -> Result<Value, Error> {
        if !self.active() || !access.active() {
            return Err(Error::Restricted);
        }
        // Survives cancellation of the worker and a reply waiting in the
        // oneshot. Only the worker can mark a write as possibly dispatched.
        let write_started = Arc::<AtomicBool>::default();
        let result = match command {
            #[cfg(target_os = "linux")]
            Command::PreviewStart { .. }
            | Command::PreviewStop { .. }
            | Command::PreviewFrame { .. } => self.preview(&access, command).await,
            Command::Inventory => {
                let has_scope = INVENTORY.scopes.iter().any(|scope| access.permits(scope));
                let failure = if self.jobs.is_some() && has_scope {
                    self.submit(&access, JobType::Ensure, &write_started)
                        .await
                        .err()
                        .map(|e| e.json())
                } else {
                    None
                };
                let mut data = self
                    .state
                    .lock()
                    .unwrap()
                    .describe(&access, self.jobs.is_some());
                #[cfg(target_os = "linux")]
                if self.can_preview(&access) {
                    data["programPreview"] = json!(true);
                }
                data["eventSocket"] = json!(access.permits("read") && self.configured());
                #[cfg(target_os = "linux")]
                if matches!(access, Access::Owner) && self.av_enabled() {
                    data["programAV"] = json!(true);
                    data["programRTC"] = json!(rtc::available().await);
                }
                if let Some(failure) = failure {
                    data["connectionError"] = failure;
                }
                Ok(data)
            }
            Command::Events { after, wait_ms } => {
                if !access.permits("read") {
                    return Err(Error::Restricted);
                }
                if wait_ms > 0 {
                    let _permit = self.subscriptions.try_acquire().map_err(|_| Error::Busy)?;
                    let mut shutdown = self.shutdown.subscribe();
                    let mut grant = access.clone();
                    // Arm while holding the state lock. A meter never queues another wake.
                    let pending = {
                        let state = self.state.lock().unwrap();
                        (state.connected
                            && !state.transitioning
                            && after <= state.sequence
                            && state
                                .events
                                .back()
                                .is_none_or(|(sequence, _, _)| *sequence <= after))
                        .then(|| state.changed.clone().notified_owned())
                    };
                    if let Some(changed) = pending {
                        if *shutdown.borrow() {
                            return Err(Error::Restricted);
                        }
                        tokio::select! {
                          _=changed=>{},
                          _=tokio::time::sleep(Duration::from_millis(wait_ms.min(3000) as u64))=>{},
                          _=grant.invalidated()=>return Err(Error::Restricted),
                          _=shutdown.changed()=>return Err(Error::Restricted),
                        }
                    }
                }
                Ok(self.state.lock().unwrap().poll(&access, after))
            }
            Command::Call {
                operation,
                args,
                collection_epoch,
            } => {
                let epoch = self.dispatch_epoch(collection_epoch)?;
                let call = check(&access, Call { operation, args })?;
                self.submit(
                    &access,
                    JobType::Calls(vec![call], false, epoch),
                    &write_started,
                )
                .await
            }
            Command::Batch {
                calls,
                collection_epoch,
            } => {
                let epoch = self.dispatch_epoch(collection_epoch)?;
                if calls.is_empty() || calls.len() > MAX_BATCH {
                    return Err(Error::Invalid(format!(
                        "Use between 1 and {MAX_BATCH} operations."
                    )));
                }
                let calls = calls
                    .into_iter()
                    .map(|call| check(&access, call))
                    .collect::<Result<Vec<_>, _>>()?;
                self.submit(&access, JobType::Calls(calls, true, epoch), &write_started)
                    .await
            }
        };
        // Last authorization check after awaiting the reply. Never return a
        // stale payload, even when OBS completed the request before revocation.
        if self.active() && access.active() {
            result
        } else if write_started.load(Ordering::Acquire) {
            Err(Error::RevokedWrite)
        } else {
            Err(Error::Restricted)
        }
    }
}

struct Worker {
    port: u16,
    password: Option<String>,
    socket: Option<Socket>,
    state: Arc<Mutex<State>>,
    disabled: watch::Receiver<bool>,
    sequence: u64,
    last_screenshot: Option<Instant>,
}

impl Worker {
    fn check_access(&self, access: &Access) -> Result<(), Error> {
        if *self.disabled.borrow() || !access.active() {
            return Err(Error::Restricted);
        }
        Ok(())
    }

    fn disconnect(&mut self) {
        self.socket = None;
        self.state.lock().unwrap().clear();
    }

    async fn run(mut self, mut jobs: mpsc::Receiver<Job>) {
        loop {
            let job = if let Some(socket) = &mut self.socket {
                tokio::select! {
                    biased;
                    message = socket.next() => {
                        match envelope(message) {
                            Ok((5, data)) => self.state.lock().unwrap().record(data),
                            Ok((7 | 9, _)) | Err(Error::Busy) => {},
                            _ => self.disconnect(),
                        }
                        continue;
                    }
                    job = jobs.recv() => job,
                }
            } else {
                jobs.recv().await
            };
            let Some(mut job) = job else { break };
            if job.reply.is_closed() || self.check_access(&job.access).is_err() {
                let _ = job.reply.send(Err(Error::Restricted));
                continue;
            }
            let mut cancellation = job.access.clone();
            let result = tokio::select! {
                biased;
                _ = cancellation.invalidated() => Err(Error::Restricted),
                _ = job.reply.closed() => Err(Error::Offline),
                result = self.handle(job.access, job.command, &job.write_started) => result,
            };
            if matches!(
                result,
                Err(Error::Offline
                    | Error::Authentication
                    | Error::Protocol
                    | Error::Uncertain
                    | Error::Restricted)
            ) && !self.state.lock().unwrap().transitioning
            {
                self.disconnect();
            }
            let _ = job.reply.send(result);
        }
    }

    async fn handle(
        &mut self,
        access: Access,
        command: JobType,
        write_started: &AtomicBool,
    ) -> Result<Value, Error> {
        if self.socket.is_none() {
            tokio::time::timeout(DEADLINE, self.connect())
                .await
                .map_err(|_| Error::Offline)??;
        }
        self.check_collection()?;
        let capabilities_stale = self.state.lock().unwrap().requests.is_empty();
        if capabilities_stale {
            self.check_access(&access)?;
            tokio::time::timeout(DEADLINE, self.refresh_capabilities())
                .await
                .map_err(|_| Error::Offline)??;
        }
        self.check_collection()?;
        let JobType::Calls(mut commands, batch, epoch) = command else {
            return Ok(empty());
        };
        let screenshot_count = commands
            .iter()
            .filter(|c| c.request.name == "GetSourceScreenshot")
            .count();
        if screenshot_count > 1
            || screenshot_count == 1
                && self
                    .last_screenshot
                    .is_some_and(|last| last.elapsed() < Duration::from_millis(650))
        {
            return Err(Error::Busy);
        }
        {
            let state = self.state.lock().unwrap();
            if epoch != state.collection_epoch {
                return Err(Error::StaleCollection);
            }
            for command in &mut commands {
                if !access.permits(&command.request.scope) {
                    return Err(Error::Restricted);
                }
                if !state.requests.contains(&command.request.name) {
                    return Err(Error::Unavailable);
                }
                command.request.adapt(&mut command.args, &state.version)?;
                if command.request.name == "GetSourceScreenshot"
                    && !state.formats.iter().any(|format| {
                        format == command.args["imageFormat"].as_str().unwrap_or_default()
                    })
                {
                    return Err(Error::Unavailable);
                }
            }
        }
        if screenshot_count == 1 {
            self.last_screenshot = Some(Instant::now());
        }

        let mutating = commands.iter().any(|c| c.request.is_mutation());
        let id = self.id();
        let mut wire: Vec<_> = commands
            .iter()
            .map(|c| json!({"requestType":c.request.name,"requestData":c.args}))
            .collect();
        let (send_op, receive_op, data) = if batch {
            (
                8,
                9,
                json!({"requestId":id, "haltOnFailure":mutating, "executionType":0, "requests":wire}),
            )
        } else {
            let mut one = wire.pop().unwrap();
            one["requestId"] = json!(id);
            (6, 7, one)
        };
        // A large batch may have been prepared in the same poll as revocation.
        self.check_access(&access)?;
        let socket = self.socket.as_mut().expect("connected session");
        let response = tokio::time::timeout(DEADLINE, async {
            // The send can be cancelled after a partial flush. Never mark
            // validation failures, queued jobs or capability probes as writes.
            if mutating {
                write_started.store(true, Ordering::Release);
            }
            send(socket, send_op, data).await?;
            receive(socket, receive_op, Some(&id), &self.state).await
        })
        .await;
        if matches!(response, Ok(Err(Error::Offline))) {
            self.disconnect();
        }
        let response = response
            .unwrap_or(Err(Error::Offline))
            .map_err(|error| if mutating { Error::Uncertain } else { error })?;
        self.check_access(&access)?;
        if batch {
            let rows = response["results"]
                .as_array()
                .filter(|rows| rows.len() <= commands.len())
                .ok_or(if mutating {
                    Error::Uncertain
                } else {
                    Error::Protocol
                })?;
            let mut results = Vec::new();
            for (index, command) in commands.iter().enumerate() {
                match rows.get(index) {
                    None if mutating
                        && results
                            .last()
                            .is_some_and(|last: &Value| last["ok"] != true) =>
                    {
                        results.push(
                            json!({"operation":command.request.name,"ok":false,"skipped":true,"status":"skipped"}),
                        )
                    }
                    None => {
                        return Err(if mutating {
                            Error::Uncertain
                        } else {
                            Error::Protocol
                        });
                    }
                    Some(row) => match validated_reply(command.request, row, &access) {
                        Ok(value) => results
                            .push(json!({"operation":command.request.name,"ok":true,"data":value,"status":"succeeded"})),
                        Err(Error::Rejected(code)) => results.push(
                            json!({"operation":command.request.name,"ok":false,"obsCode":code,"status":"failed"}),
                        ),
                        Err(error) => return Err(if mutating { Error::Uncertain } else { error }),
                    },
                }
            }
            return Ok(json!({"results":results}));
        }
        validated_reply(commands[0].request, &response, &access)
            .map(|value| json!({"operation":commands[0].request.name,"data":value}))
            .map_err(|error| {
                if mutating && matches!(error, Error::Protocol) {
                    Error::Uncertain
                } else {
                    error
                }
            })
    }

    fn id(&mut self) -> String {
        self.sequence += 1;
        format!("next-desk-{}", self.sequence)
    }

    fn check_collection(&mut self) -> Result<(), Error> {
        // A job can win just before an event arrives. Drain messages already
        // readable before sending either a capability probe or a user RPC.
        let socket = self.socket.as_mut().ok_or(Error::Offline)?;
        for _ in 0..128 {
            let Some(message) = socket.next().now_or_never() else {
                return if self.state.lock().unwrap().transitioning {
                    Err(Error::Transitioning)
                } else {
                    Ok(())
                };
            };
            match envelope(message) {
                Ok((5, data)) => self.state.lock().unwrap().record(data),
                Ok((7 | 9, _)) | Err(Error::Busy) => {}
                _ => return Err(Error::Offline),
            }
        }
        Err(Error::Busy)
    }

    async fn connect(&mut self) -> Result<(), Error> {
        let config = WebSocketConfig::default()
            .max_message_size(Some(2 * 1024 * 1024))
            .max_frame_size(Some(2 * 1024 * 1024))
            .max_write_buffer_size(1024 * 1024);
        let (mut socket, _) =
            connect_async_with_config(format!("ws://127.0.0.1:{}", self.port), Some(config), true)
                .await
                .map_err(|_| Error::Offline)?;
        let hello = receive(&mut socket, 0, None, &self.state).await?;
        if hello["rpcVersion"]
            .as_u64()
            .is_none_or(|version| version < 1)
        {
            return Err(Error::Protocol);
        }
        let version = hello["obsWebSocketVersion"].as_str().unwrap_or("5.0.0");
        let mut identify =
            json!({"rpcVersion":1,"eventSubscriptions":schema::subscriptions(version)});
        if let Some(auth) = hello.get("authentication") {
            let password = self.password.as_deref().ok_or(Error::Authentication)?;
            let salt = auth["salt"].as_str().ok_or(Error::Protocol)?;
            let challenge = auth["challenge"].as_str().ok_or(Error::Protocol)?;
            let secret = STANDARD.encode(Sha256::digest(format!("{password}{salt}")));
            identify["authentication"] =
                json!(STANDARD.encode(Sha256::digest(format!("{secret}{challenge}"))));
        }
        send(&mut socket, 1, identify).await?;
        let identified = receive(&mut socket, 2, None, &self.state)
            .await
            .map_err(|e| match e {
                Error::Offline if hello.get("authentication").is_some() => Error::Authentication,
                e => e,
            })?;
        if identified["negotiatedRpcVersion"] != 1 {
            return Err(Error::Protocol);
        }
        self.state.lock().unwrap().connected = true;
        self.socket = Some(socket);
        Ok(())
    }

    async fn refresh_capabilities(&mut self) -> Result<(), Error> {
        let epoch = self.state.lock().unwrap().collection_epoch;
        let id = self.id();
        let socket = self.socket.as_mut().ok_or(Error::Offline)?;
        send(
            socket,
            6,
            json!({"requestType":"GetVersion","requestId":id}),
        )
        .await?;
        let reply = receive(socket, 7, Some(&id), &self.state).await?;
        let version = validated_reply(
            schema::request("GetVersion").unwrap(),
            &reply,
            &Access::Owner,
        )?;
        let string_list = |key: &str| {
            version[key]
                .as_array()
                .into_iter()
                .flatten()
                .filter_map(Value::as_str)
                .map(str::to_owned)
        };
        {
            let mut state = self.state.lock().unwrap();
            if state.transitioning || state.collection_epoch != epoch {
                return Err(Error::Transitioning);
            }
            state.requests = string_list("availableRequests").collect();
            // GetVersion just answered successfully. Older servers can omit
            // this entry or the whole list. Keep other unadvertised RPCs disabled.
            state.requests.insert("GetVersion".into());
            state.version = version["obsWebSocketVersion"]
                .as_str()
                .ok_or(Error::Protocol)?
                .into();
            state.obs_version = version["obsVersion"].as_str().unwrap_or_default().into();
            state.formats = string_list("supportedImageFormats").collect();
        }
        Ok(())
    }
}

fn validated_reply(request: &Request, data: &Value, access: &Access) -> Result<Value, Error> {
    if data["requestType"] != request.name {
        return Err(Error::Protocol);
    }
    match data["requestStatus"]["result"].as_bool() {
        Some(true) => {
            let screenshot = request.name == "GetSourceScreenshot";
            if !request.output.is_empty() && !data["responseData"].is_object() {
                return Err(Error::Protocol);
            }
            let mut projected =
                schema::project(&request.output, data["responseData"].clone(), screenshot);
            if screenshot && projected.get("imageData").is_none() {
                return Err(Error::Protocol);
            }
            if request.name == "GetCurrentSceneTransition" && !matches!(access, Access::Owner) {
                projected
                    .as_object_mut()
                    .expect("projected object")
                    .remove("transitionSettings");
            }
            Ok(projected)
        }
        Some(false) => Err(Error::Rejected(
            data["requestStatus"]["code"].as_i64().unwrap_or_default(),
        )),
        None => Err(Error::Protocol),
    }
}

fn envelope(
    message: Option<Result<Message, tokio_tungstenite::tungstenite::Error>>,
) -> Result<(u64, Value), Error> {
    match message {
        Some(Ok(Message::Ping(_) | Message::Pong(_))) => Err(Error::Busy),
        Some(Ok(Message::Text(text))) => {
            let mut value: Value = serde_json::from_str(&text).map_err(|_| Error::Protocol)?;
            let op = value["op"].as_u64().ok_or(Error::Protocol)?;
            if !value["d"].is_object() {
                return Err(Error::Protocol);
            }
            Ok((op, value["d"].take()))
        }
        Some(Ok(Message::Close(_))) | Some(Err(_)) | None => Err(Error::Offline),
        _ => Err(Error::Protocol),
    }
}

async fn send(socket: &mut Socket, op: u8, data: Value) -> Result<(), Error> {
    socket
        .send(Message::text(json!({"op":op,"d":data}).to_string()))
        .await
        .map_err(|_| Error::Offline)
}

async fn receive(
    socket: &mut Socket,
    expected: u64,
    id: Option<&str>,
    state: &Mutex<State>,
) -> Result<Value, Error> {
    loop {
        match envelope(socket.next().await) {
            Ok((5, event)) => state.lock().unwrap().record(event),
            Ok((op, data)) if op == expected && id.is_none_or(|id| data["requestId"] == id) => {
                return Ok(data);
            }
            Ok((7 | 9, _)) | Err(Error::Busy) => continue,
            Ok(_) => return Err(Error::Protocol),
            Err(error) => return Err(error),
        }
    }
}
