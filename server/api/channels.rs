// Read-only panel feeds. No RPCs or reusable device credentials enter these sockets.
use super::*;
use axum::{body::Body, extract::Request, response::Response};
use futures_util::{SinkExt, StreamExt};
use hyper_util::rt::TokioIo;
use tokio::time::timeout;
use tokio_tungstenite::{
    WebSocketStream,
    tungstenite::{
        Message,
        handshake::server::create_response_with_body,
        protocol::{Role, WebSocketConfig},
    },
};

type Socket = WebSocketStream<TokioIo<hyper::upgrade::Upgraded>>;
struct Ticket {
    host: String,
    until: Instant,
    revision: u64,
    generation: u64,
    grant: u64,
    access: obs::Access,
    client: Arc<obs::Client>,
    feed: Feed,
}
enum Feed {
    Events(u64),
    #[cfg(target_os = "linux")]
    Program {
        epoch: u64,
        rtc: bool,
    },
}
pub(super) struct Feeds {
    pending: HashMap<String, Ticket>,
    slots: Arc<tokio::sync::Semaphore>,
}
impl Default for Feeds {
    fn default() -> Self {
        Self {
            pending: HashMap::new(),
            slots: Arc::new(tokio::sync::Semaphore::new(32)),
        }
    }
}
fn host(headers: &HeaderMap) -> Result<&str, Failure> {
    if headers.get_all("origin").iter().count() != 1 || headers.get_all("host").iter().count() != 1
    {
        return Err(deny());
    }
    headers["host"].to_str().map_err(|_| deny())
}
pub(super) fn ticket(
    ep: &Endpoint,
    desk: &mut Desk,
    headers: &HeaderMap,
    owner: bool,
    token: Option<&str>,
    body: &Value,
) -> Reply {
    let host = host(headers)?.to_owned();
    let id = body["id"].as_str().ok_or_else(deny)?;
    if body["revision"] != desk.revision
        || body["plugin"] != "obs"
        || !(id == "@panel:obs" && desk.panel_shortcut("obs", owner, token)
            || desk
                .board
                .all()
                .any(|p| p.id == id && desk.catalog.panel_for(p) == Some("obs")))
    {
        return Err(deny());
    }
    let access = desk.obs_access(owner, token)?;
    let feed = match body["feed"].as_str() {
        Some("events") if access.permits("read") => {
            Feed::Events(body["after"].as_u64().ok_or_else(deny)?)
        }
        #[cfg(target_os = "linux")]
        Some("program") if owner && ep.addr.ip().is_loopback() => {
            let epoch = body["collectionEpoch"].as_u64().ok_or_else(deny)?;
            if !desk.obs.av_ready(epoch) {
                return Err(deny());
            }
            let rtc = match body.get("transport").map(Value::as_str) {
                None | Some(Some("ws")) => false,
                Some(Some("rtc")) if obs::rtc::enabled() => true,
                _ => return Err(deny()),
            };
            Feed::Program { epoch, rtc }
        }
        _ => return Err(deny()),
    };
    let now = Instant::now();
    desk.feeds
        .pending
        .retain(|_, t| t.until > now && t.access.active());
    if desk.feeds.pending.len() >= 32 {
        return Err(busy());
    }
    let key = secret();
    desk.feeds.pending.insert(
        key.clone(),
        Ticket {
            host,
            until: now + Duration::from_secs(5),
            revision: desk.revision,
            generation: ep.epoch,
            grant: desk.grant_version(token),
            access,
            client: desk.obs.clone(),
            feed,
        },
    );
    Ok(Json(json!({"ticket":key})))
}
impl Ticket {
    async fn valid(&self, ep: &Endpoint) -> bool {
        #[cfg(target_os = "linux")]
        if let Feed::Program { epoch, rtc } = self.feed
            && (!self.client.av_ready(epoch) || (rtc && !obs::rtc::enabled()))
        {
            return false;
        }
        let d = ep.shared.lock().await;
        d.revision == self.revision
            && Arc::ptr_eq(&self.client, &d.obs)
            && self.client.active()
            && self.access.active()
            && (ep.addr.ip().is_loopback()
                || (self.generation == d.epoch && d.addresses.contains(&ep.addr)))
    }
}
pub async fn upgrade(State(ep): State<Endpoint>, mut req: Request) -> Result<Response, Failure> {
    let headers = req.headers();
    ep.check_host(headers)?;
    let host = host(headers)?;
    let key = headers
        .get("sec-websocket-protocol")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("desk.v1, ticket."))
        .ok_or_else(deny)?;
    let mut response = create_response_with_body(&req, Body::empty).map_err(|_| deny())?;
    let (ticket, permit) = {
        let mut d = ep.shared.lock().await;
        let t = d.feeds.pending.remove(key).ok_or_else(deny)?;
        if t.host != host || Instant::now() >= t.until {
            return Err(deny());
        }
        (
            t,
            d.feeds
                .slots
                .clone()
                .try_acquire_owned()
                .map_err(|_| busy())?,
        )
    };
    if !ticket.valid(&ep).await {
        return Err(deny());
    }
    response
        .headers_mut()
        .insert("sec-websocket-protocol", "desk.v1".parse().unwrap());
    let upgrade = hyper::upgrade::on(&mut req);
    tokio::spawn(async move {
        let _permit = permit;
        let Ok(Ok(io)) = timeout(Duration::from_secs(3), upgrade).await else {
            return;
        };
        let limit = match ticket.feed {
            #[cfg(target_os = "linux")]
            Feed::Program { rtc: true, .. } => 32768,
            _ => 32,
        };
        let config = WebSocketConfig::default()
            .max_message_size(Some(limit))
            .max_frame_size(Some(limit))
            .write_buffer_size(0)
            .max_write_buffer_size(1_020_000);
        let mut ws =
            WebSocketStream::from_raw_socket(TokioIo::new(io), Role::Server, Some(config)).await;
        let mut access = ticket.access.clone();
        tokio::select! {
          _=access.invalidated()=>{},
          _=async{
             loop {
                 tokio::time::sleep(Duration::from_millis(100)).await;
                 if !ticket.valid(&ep).await{break}
             }
          }=>{},
          _=serve(&ep,&ticket,&mut ws)=>{},
        }
        let _ = timeout(Duration::from_millis(100), ws.close(None)).await;
    });
    Ok(response)
}

// One outstanding delivery per reader. Slow consumers retain no unbounded backlog.
async fn exchange(ws: &mut Socket, msg: Message) -> Option<()> {
    timeout(Duration::from_secs(2), async {
        ws.send(msg).await.ok()?;
        match ws.next().await? {
            Ok(Message::Text(s)) if s == "next" => Some(()),
            _ => None,
        }
    })
    .await
    .ok()?
}
async fn serve(ep: &Endpoint, t: &Ticket, ws: &mut Socket) -> Option<()> {
    if !t.valid(ep).await {
        return None;
    }
    match t.feed {
        Feed::Events(mut cursor) => {
            let mut sent = Instant::now();
            loop {
                let mut data = tokio::select! {
                   _=ws.next()=>return None,
                   result=t.client.command(t.access.clone(),obs::Command::Events{after:cursor,wait_ms:180})=>result.ok()?
                };
                if !t.valid(ep).await {
                    return None;
                }
                let next = data["cursor"].as_u64()?;
                let reset = data["connected"] != true
                    || data["capabilitiesStale"] == true
                    || data["gap"] == true;
                if !reset && next == cursor && sent.elapsed() < Duration::from_millis(1200) {
                    continue;
                }
                data["grantRevision"] = json!(t.grant);
                data["revision"] = json!(t.revision);
                let mut text = data.to_string();
                if text.len() > 256 * 1024 {
                    data["events"] = json!([]);
                    data["gap"] = json!(true);
                    text = data.to_string();
                }
                exchange(ws, Message::text(text)).await?;
                if data["connected"] != true {
                    return None;
                }
                sent = Instant::now();
                cursor = next;
                tokio::time::sleep(Duration::from_millis(if reset { 200 } else { 30 })).await;
            }
        }
        #[cfg(target_os = "linux")]
        Feed::Program { epoch, rtc } => {
            if !ep.addr.ip().is_loopback() || !matches!(t.access, obs::Access::Owner) {
                return None;
            }
            // Explicit credit before the module attaches either callback.
            exchange(ws, Message::text("ready")).await?;
            if !t.valid(ep).await {
                return None;
            }
            let lease = t.client.reserve_av()?;
            // Reserve the exclusive lease before signaling. Delay libobs
            // attachment until ICE is connected and the grant is rechecked.
            let mut sender = if rtc {
                Some(
                    timeout(Duration::from_secs(4), async {
                        ws.send(Message::text("create")).await.ok()?;
                        let Message::Text(offer) = ws.next().await?.ok()? else {
                            return None;
                        };
                        let (mut sender, answer) =
                            obs::rtc::Sender::start(lease.mode, &offer).await?;
                        exchange(ws, Message::text(answer)).await?;
                        sender.ready().await?;
                        Some(sender)
                    })
                    .await
                    .ok()??,
                )
            } else {
                None
            };
            if !t.valid(ep).await {
                return None;
            }
            let mut stream = t.client.open_av(epoch, lease).await?;
            let mut beat = Instant::now();
            if let Some(sender) = sender.as_mut() {
                loop {
                    let packet = tokio::select! {_=ws.next()=>return None,v=stream.packet()=>v?};
                    if !t.valid(ep).await {
                        return None;
                    }
                    tokio::select! {_=ws.next()=>return None,
                    sent=timeout(Duration::from_millis(500),sender.push(&packet))=>sent.ok()??}
                    if beat.elapsed() > Duration::from_millis(450) {
                        exchange(ws, Message::text("rtc")).await?;
                        beat = Instant::now();
                    }
                }
            }
            loop {
                let frame =
                    tokio::select! {_=ws.next()=>return None,result=stream.frame()=>result?};
                if !t.valid(ep).await {
                    return None;
                }
                exchange(ws, Message::binary(frame)).await?;
                if !t.valid(ep).await {
                    return None;
                }
            }
        }
    }
}
