pub mod channels;
use crate::obs;
use crate::plugins::manager::Store;
use crate::{board::Board, controls, controls::Action, plugins::Registry};
use axum::{
    Json,
    body::Bytes,
    extract::{Path, State},
    http::{HeaderMap, Method, StatusCode},
};
use rand::distr::{Alphanumeric, SampleString};
use serde_json::{Value, json};
use std::{
    collections::HashMap,
    io,
    net::SocketAddr,
    path::PathBuf,
    sync::Arc,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use tokio::sync::Mutex;

pub(crate) type Shared = Arc<Mutex<Desk>>;
type Failure = (StatusCode, Json<Value>);
type Reply = Result<Json<Value>, Failure>;
fn fail(status: StatusCode, message: &str) -> Failure {
    (status, Json(json!({"error":message})))
}
fn invalid(message: &str) -> Failure {
    fail(StatusCode::BAD_REQUEST, message)
}
fn deny() -> Failure {
    fail(StatusCode::FORBIDDEN, "Acceso denegado.")
}
fn obs_failure(error: obs::Error) -> Failure {
    (error.status(), Json(error.json()))
}

struct ObsGrant {
    id: String,
    scopes: Arc<[String]>,
    version: u64,
    revoke: tokio::sync::watch::Sender<bool>,
}

impl ObsGrant {
    fn replace_scopes(&mut self, scopes: Arc<[String]>) {
        self.revoke = tokio::sync::watch::channel(false).0;
        self.scopes = scopes;
        self.version += 1;
    }
}

struct Invite {
    code: String,
    expires: Instant,
    obs_scopes: Arc<[String]>,
}
fn secret() -> String {
    Alphanumeric.sample_string(&mut rand::rng(), 36)
}
fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

#[derive(Clone)]
pub struct Endpoint {
    shared: Shared,
    addr: SocketAddr,
    epoch: u64,
}
impl Endpoint {
    pub fn new(shared: Shared, addr: SocketAddr) -> Self {
        Self {
            shared,
            addr,
            epoch: 0,
        }
    }
    fn check(&self, headers: &HeaderMap) -> Result<(), Failure> {
        self.check_host(headers)?;
        if headers.get("x-next-desk").is_none_or(|h| h != "1") {
            return Err(deny());
        }
        Ok(())
    }
    fn check_host(&self, headers: &HeaderMap) -> Result<(), Failure> {
        let host = headers
            .get("host")
            .and_then(|h| h.to_str().ok())
            .ok_or_else(deny)?;
        let local = self.addr.ip().is_loopback();
        if !(host == self.addr.to_string()
            || local && host == format!("localhost:{}", self.addr.port()))
            || headers
                .get("origin")
                .is_some_and(|h| h != &format!("http://{host}"))
        {
            return Err(deny());
        }
        Ok(())
    }
}
pub struct Desk {
    board: Board,
    catalog: Registry,
    inventory: Value,
    catalog_version: String,
    file: PathBuf,
    revision: u64,
    values: HashMap<String, u64>,
    phones: HashMap<String, Instant>,
    obs_grants: HashMap<String, ObsGrant>,
    obs: Arc<obs::Client>,
    addresses: Vec<SocketAddr>,
    epoch: u64,
    servers: Vec<(SocketAddr, tokio::task::AbortHandle)>,
    invite: Option<Invite>,
    last_action: Option<Instant>,
    controls: Arc<Mutex<controls::Device>>,
    feeds: channels::Feeds,
    reads: Arc<tokio::sync::Semaphore>,
}
impl Desk {
    pub fn load(file: PathBuf, addresses: Vec<SocketAddr>) -> io::Result<Shared> {
        let (catalog, inventory) = Store::load(&file)?.build().map_err(io::Error::other)?;
        Ok(Arc::new(Mutex::new(Self {
            board: Board::load(&file, &catalog)?,
            catalog,
            inventory,
            catalog_version: secret(),
            file,
            revision: 0,
            values: HashMap::new(),
            phones: HashMap::new(),
            obs_grants: HashMap::new(),
            obs: Arc::new(obs::Client::from_env()),
            addresses,
            epoch: 0,
            servers: vec![],
            invite: None,
            last_action: None,
            controls: Arc::default(),
            feeds: channels::Feeds::default(),
            reads: Arc::new(tokio::sync::Semaphore::new(4)),
        })))
    }
    fn grant_version(&self, token: Option<&str>) -> u64 {
        token
            .and_then(|t| self.obs_grants.get(t))
            .map_or(0, |g| g.version)
    }

    fn device_grants(&self, grants: &Value) -> Result<Arc<[String]>, Failure> {
        // A manifest may label host-defined scopes, never define permissions.
        let Some(map) = grants.as_object() else {
            return Err(invalid("Expected device grants."));
        };
        if map
            .iter()
            .any(|(id, scopes)| id != "obs" || !scopes.is_array())
        {
            return Err(invalid("Unknown or invalid device grant."));
        }
        self.obs_scopes(&grants["obs"])
    }

    fn obs_scopes(&self, value: &Value) -> Result<Arc<[String]>, Failure> {
        let scopes = obs::parse_scopes(value).map_err(obs_failure)?;
        if !scopes.is_empty() && !self.catalog.bundled("obs") {
            return Err(deny());
        }
        Ok(scopes)
    }

    fn obs_access(&self, owner: bool, token: Option<&str>) -> Result<obs::Access, Failure> {
        if !self.catalog.bundled("obs") || !self.obs.active() {
            return Err(deny());
        }
        if owner {
            return Ok(obs::Access::Owner);
        }
        let token = token.ok_or_else(deny)?;
        let expires = self.phones.get(token).ok_or_else(deny)?;
        let grant = self
            .obs_grants
            .get(token)
            .filter(|grant| !grant.scopes.is_empty())
            .ok_or_else(deny)?;
        Ok(obs::Access::Paired {
            scopes: grant.scopes.clone(),
            expires: *expires,
            revoked: grant.revoke.subscribe(),
        })
    }

    fn panel_shortcut(&self, name: &str, owner: bool, token: Option<&str>) -> bool {
        // The server grants shortcuts, never a flag supplied by a package.
        name == "obs" && self.obs.configured() && self.obs_access(owner, token).is_ok()
    }

    fn reset_phones(&mut self) {
        self.invite = None;
        self.phones.clear();
        self.obs_grants.clear();
    }
    fn snapshot(&self, host: bool) -> Json<Value> {
        Json(
            json!({"catalogVersion":self.catalog_version,"board":self.board,"values":self.values,"revision":self.revision,"host":host,
            "lan":!self.addresses.is_empty(),"devices":self.phones.len(),"native":true,
            "platform":std::env::consts::OS}),
        )
    }
    fn validate_board(&self, mut body: Value) -> Result<Board, Failure> {
        let next: Board = serde_json::from_value(body["board"].take())
            .map_err(|_| invalid("Formato de panel inválido."))?;
        next.validate(&self.catalog).map_err(invalid)
    }
    fn save(&mut self, body: Value) -> Result<(), Failure> {
        let next = self.validate_board(body)?;
        next.save(&self.file).map_err(|_| {
            fail(
                StatusCode::INTERNAL_SERVER_ERROR,
                "No se pudo guardar el panel.",
            )
        })?;
        self.values.retain(|id, _| {
            self.board.all().any(|old| {
                old.id == *id
                    && next.all().any(|new| {
                        new.id == *id && new.action == old.action && new.value == old.value
                    })
            })
        });
        self.board = next;
        self.revision += 1;
        Ok(())
    }
    fn run(&mut self, body: &Value) -> Result<Option<Action>, Failure> {
        let pad = self
            .board
            .all()
            .find(|p| body["id"] == p.id)
            .ok_or_else(|| invalid("Botón desconocido."))?;
        let reset = body["reset"] == true;
        match self.catalog.handler(pad) {
            "counter" => {
                let n = self.values.entry(pad.id.clone()).or_default();
                *n = if reset { 0 } else { n.saturating_add(1) };
            }
            "timer" => {
                let end = self.values.entry(pad.id.clone()).or_default();
                let now = now_ms();
                *end = if reset || *end > now {
                    0
                } else {
                    now + pad
                        .value
                        .parse::<u64>()
                        .map_err(|_| invalid("Duración inválida."))?
                        * 1000
                };
            }
            h if h.starts_with("native.") => {
                let action = serde_json::from_value(json!(&h[7..]))
                    .map_err(|_| invalid("Control no registrado."))?;
                if self
                    .last_action
                    .is_some_and(|t| t.elapsed() < Duration::from_millis(80))
                {
                    return Err(busy());
                }
                self.last_action = Some(Instant::now());
                return Ok(Some(action));
            }
            _ => return Err(invalid("Control no disponible.")),
        }
        Ok(None)
    }
}
fn busy() -> Failure {
    fail(StatusCode::TOO_MANY_REQUESTS, "Espera un instante.")
}

// CLI calls, panel commands and saved buttons share the same scope checks,
// queue, event projection and post-await revocation barrier.
async fn dispatch_obs(
    desk: tokio::sync::MutexGuard<'_, Desk>,
    owner: bool,
    token: Option<&str>,
    command: obs::Command,
    legacy: bool,
) -> Reply {
    let access = desk.obs_access(owner, token)?;
    let version = desk.grant_version(token);
    let client = desk.obs.clone();
    drop(desk);
    let poll = matches!(
        command,
        obs::Command::Inventory | obs::Command::Events { .. }
    );
    // The client checks the grant again after awaiting the worker, while it
    // still knows whether a write could have reached OBS.
    let mut result = client.command(access, command).await.map_err(obs_failure)?;
    if poll {
        result["grantRevision"] = json!(version);
    }
    Ok(Json(if legacy { Value::Null } else { result }))
}

pub async fn handle(
    State(endpoint): State<Endpoint>,
    Path(route): Path<String>,
    method: Method,
    headers: HeaderMap,
    bytes: Bytes,
) -> Reply {
    endpoint.check(&headers)?;
    let body: Value = if bytes.is_empty() {
        Value::Null
    } else {
        serde_json::from_slice(&bytes).map_err(|_| invalid("JSON inválido."))?
    };
    let mut desk = endpoint.shared.lock().await;
    let now = Instant::now();
    desk.phones.retain(|_, end| *end > now);
    {
        let Desk {
            phones, obs_grants, ..
        } = &mut *desk;
        obs_grants.retain(|token, _| phones.contains_key(token));
    }
    let local = endpoint.addr.ip().is_loopback();
    let owner = local && !headers.contains_key("authorization");
    if !local && (endpoint.epoch != desk.epoch || !desk.addresses.contains(&endpoint.addr)) {
        return Err(deny());
    }
    if !local && route == "pair" && method == Method::POST {
        let invite = desk
            .invite
            .as_ref()
            .filter(|invite| invite.expires > now && body["code"] == invite.code)
            .ok_or_else(deny)?;
        let scopes = invite.obs_scopes.clone();
        desk.invite = None;
        let token = secret();
        let (revoke, _) = tokio::sync::watch::channel(false);
        desk.obs_grants.insert(
            token.clone(),
            ObsGrant {
                id: secret(),
                scopes,
                version: 0,
                revoke,
            },
        );
        desk.phones
            .insert(token.clone(), now + Duration::from_secs(8 * 3600));
        return Ok(Json(json!({"token":token})));
    }
    let token = headers
        .get("authorization")
        .and_then(|h| h.to_str().ok())
        .and_then(|s| s.strip_prefix("Bearer "));
    if !owner && !token.is_some_and(|t| desk.phones.contains_key(t)) {
        return Err(fail(
            StatusCode::UNAUTHORIZED,
            "Vuelve a escanear el código desde el equipo.",
        ));
    }
    match (method, route.as_str()) {
        (Method::GET, "desk") => {}
        (Method::POST, "channel") => {
            return channels::ticket(&endpoint, &mut desk, &headers, owner, token, &body);
        }
        (Method::POST, "obs") => {
            let command =
                serde_json::from_value(body).map_err(|_| invalid("Invalid OBS command."))?;
            return dispatch_obs(desk, owner, token, command, false).await;
        }
        (Method::GET, "devices" | "obs-devices") if owner => {
            let devices: Vec<_> = desk
                .obs_grants
                .values()
                .map(|grant| {
                    if route == "devices" {
                        json!({"id":grant.id,"version":grant.version,"grants":{"obs":&*grant.scopes}})
                    } else {
                        json!({"id":grant.id,"scopes":&*grant.scopes})
                    }
                })
                .collect();
            return Ok(Json(json!({"devices":devices})));
        }
        (Method::POST, "devices" | "obs-devices") if owner => {
            let id = body["id"].as_str().ok_or_else(deny)?;
            let (token, version) = desk
                .obs_grants
                .iter()
                .find(|(_, grant)| grant.id == id)
                .map(|(token, grant)| (token.clone(), grant.version))
                .ok_or_else(deny)?;
            if body["revoke"] == true {
                desk.phones.remove(&token);
                desk.obs_grants.remove(&token);
            } else {
                let scopes = if route == "devices" {
                    if body["version"] != version {
                        return Err(fail(
                            StatusCode::CONFLICT,
                            "Device permissions changed. Reload before saving.",
                        ));
                    }
                    desk.device_grants(&body["grants"])?
                } else {
                    desk.obs_scopes(&body["scopes"])?
                };
                let grant = desk.obs_grants.get_mut(&token).expect("matched device");
                if grant.scopes != scopes {
                    grant.replace_scopes(scopes);
                }
                if route == "devices" {
                    return Ok(Json(json!({"ok":true,"version":grant.version})));
                }
            }
            return Ok(Json(json!({"ok":true})));
        }
        (Method::GET, "lan") if owner => return Ok(Json(desk.network(endpoint.addr.port()))),
        (Method::PUT, "lan") if owner => {
            let next = match body["enabled"].as_bool() {
                Some(false) => None,
                Some(true) => {
                    let ip = body["address"]
                        .as_str()
                        .and_then(|v| v.parse::<std::net::Ipv4Addr>().ok())
                        .filter(|ip| interfaces().contains(ip))
                        .ok_or_else(|| invalid("Elige una dirección privada de este equipo."))?;
                    let port = body["port"]
                        .as_u64()
                        .filter(|n| (1024..=65535).contains(n))
                        .ok_or_else(|| invalid("Puerto LAN inválido."))?
                        as u16;
                    let addr = SocketAddr::from((ip, port));
                    if desk.addresses.contains(&addr) {
                        // --lan can start several listeners. Keep the selected socket open.
                        if desk.addresses.len() > 1 {
                            desk.restrict_lan(Some(addr));
                        }
                        return Ok(Json(desk.network(endpoint.addr.port())));
                    }
                    let listener = bind_lan(addr)
                        .map_err(|_| invalid("No se pudo abrir ese puerto. Elige otro."))?;
                    Some((addr, listener))
                }
                _ => return Err(invalid("Configuración LAN inválida.")),
            };
            desk.restrict_lan(None);
            if let Some((addr, listener)) = next {
                desk.attach(&endpoint.shared, addr, listener);
            }
            return Ok(Json(desk.network(endpoint.addr.port())));
        }
        (Method::GET, "apps" | "mixer") if owner => {
            let _guard = desk.reads.clone().try_acquire_owned().map_err(|_| busy())?;
            drop(desk);
            return if route == "apps" {
                crate::desktop::apps().await
            } else {
                crate::desktop::execute(crate::desktop::Command::Sessions).await
            }
            .map(Json)
            .map_err(invalid);
        }
        (Method::GET, "icons") => return Ok(Json(json!(desk.board.icons))),
        // Register the image for a draft. PUT desk commits the registry and buttons atomically.
        (Method::POST, "icons") if owner => {
            drop(desk);
            let image = body["image"]
                .as_str()
                .ok_or_else(|| invalid("Missing image."))?;
            let id = crate::icons::register(image).map_err(invalid)?;
            return Ok(Json(json!({"id":id})));
        }
        (Method::GET, "catalog") => {
            return Ok(Json(
                json!({"version":desk.catalog_version,"plugins":desk.catalog.manifests}),
            ));
        }
        (Method::POST, "panel") => {
            let name = body["plugin"].as_str().ok_or_else(deny)?;
            if !owner
                && !desk.panel_shortcut(name, owner, token)
                && !desk
                    .board
                    .all()
                    .any(|p| desk.catalog.panel_for(p) == Some(name))
            {
                return Err(deny());
            }
            if desk.catalog.bundled(name) {
                desk.obs_access(owner, token)?;
            }
            return desk.catalog.panel(name).map(Json).ok_or_else(deny);
        }
        // The owner sees the same validated snapshot as the picker, even if
        // the on-disk plugin tree is being edited or a reload was rejected.
        (Method::GET, "manage") if owner => return Ok(Json(desk.inventory.clone())),
        (Method::POST, "reload" | "manage") if owner => {
            let mut store = Store::load(&desk.file)
                .map_err(|_| invalid("Revisa la instalación de plugins."))?;
            if route == "manage" {
                if body["version"] != desk.catalog_version {
                    return Err(fail(
                        StatusCode::CONFLICT,
                        "El catálogo cambió. Vuelve a cargarlo.",
                    ));
                }
                if body["op"] == "disable"
                    && !desk.catalog.manifests.iter().any(|m| m["id"] == body["id"])
                {
                    return Err(deny());
                }
                store.change(&body).map_err(invalid)?;
            }
            let (registry, inventory) = store.build().map_err(invalid)?;
            for pad in desk.board.all() {
                registry.validate(pad).map_err(|_| {
                    invalid("El catálogo nuevo no es compatible con los botones guardados.")
                })?;
                if registry.handler(pad) != desk.catalog.handler(pad) {
                    return Err(invalid(
                        "Cambia primero los botones que usan la acción modificada.",
                    ));
                }
            }
            if route == "manage" {
                store
                    .save(&desk.file)
                    .map_err(|_| invalid("No se pudo guardar el catálogo. Límite de 8 MiB."))?;
            }
            if desk.catalog.bundled("obs") && !registry.bundled("obs") {
                desk.obs.disable();
                desk.invite = None;
                // Even a previously empty grant can have an unsaved edit open.
                for grant in desk.obs_grants.values_mut() {
                    grant.replace_scopes(Arc::from([]));
                }
            } else if !desk.catalog.bundled("obs") && registry.bundled("obs") {
                desk.obs = Arc::new(obs::Client::from_env());
            }
            desk.inventory = inventory;
            desk.catalog = registry;
            desk.catalog_version = secret();
            desk.revision += 1;
        }
        (Method::POST, "invite") if owner && !desk.addresses.is_empty() => {
            let obs_scopes = if let Some(grants) = body.get("grants") {
                if body
                    .get("catalogVersion")
                    .is_some_and(|v| v != &desk.catalog_version)
                {
                    return Err(fail(
                        StatusCode::CONFLICT,
                        "Plugin catalog changed. Reload before inviting.",
                    ));
                }
                if body.get("obsScopes").is_some() {
                    return Err(invalid("Ambiguous device grants."));
                }
                desk.device_grants(grants)?
            } else {
                desk.obs_scopes(&body["obsScopes"])?
            };
            let code = secret();
            let urls: Vec<_> = desk
                .addresses
                .iter()
                .map(|addr| format!("http://{addr}/#pair={code}"))
                .collect();
            desk.invite = Some(Invite {
                code,
                expires: now + Duration::from_secs(60),
                obs_scopes,
            });
            return Ok(Json(json!({"urls":urls,"expires":now_ms()+60000})));
        }
        (Method::POST, "revoke") if owner => {
            desk.reset_phones();
        }
        (Method::PUT, "desk" | "validate") if owner => {
            if body["revision"] != desk.revision
                || body
                    .get("catalogVersion")
                    .is_some_and(|v| v != &desk.catalog_version)
            {
                return Err(fail(
                    StatusCode::CONFLICT,
                    "El panel cambió. Cancela la edición y vuelve a abrirla.",
                ));
            }
            if route == "validate" {
                desk.validate_board(body)?;
                return Ok(Json(json!({"revision":desk.revision})));
            }
            desk.save(body)?;
        }
        (Method::POST, "plugin") => {
            if body["revision"] != desk.revision {
                return Err(fail(StatusCode::CONFLICT, "El panel cambió."));
            }
            // Virtual shortcut IDs cannot collide with valid persisted pad IDs.
            let pad = desk.board.all().find(|p| body["id"] == p.id);
            let shortcut = body["id"]
                .as_str()
                .and_then(|id| id.strip_prefix("@panel:"))
                .is_some_and(|id| body["plugin"] == id && desk.panel_shortcut(id, owner, token));
            if pad.is_none() && !shortcut && (!owner || !body["id"].is_null()) {
                return Err(deny());
            }
            let command = desk.catalog.resolve(pad, &body).map_err(invalid)?;
            if let crate::plugins::Request::Obs { command, legacy } = command {
                return dispatch_obs(desk, owner, token, command, legacy).await;
            }
            // A single volume pad must not expose unrelated audio sessions to a paired device.
            let fixed_desktop = matches!(&command, crate::plugins::Request::Desktop(_))
                && pad.is_some_and(|p| desk.catalog.panel_for(p).is_none());
            let read_only = matches!(
                &command,
                crate::plugins::Request::Monitor
                    | crate::plugins::Request::Desktop(crate::desktop::Command::Sessions)
                    | crate::plugins::Request::Serein(crate::serein::Command::Status)
            ) || matches!(&command, crate::plugins::Request::Sonora(body) if body.get("search").is_some() || body["queue"]=="snapshot");
            let _guard = if read_only {
                Some(desk.reads.clone().try_acquire_owned().map_err(|_| busy())?)
            } else {
                None
            };
            let mut control = if read_only {
                None
            } else {
                if desk
                    .last_action
                    .is_some_and(|t| t.elapsed() < Duration::from_millis(80))
                {
                    return Err(busy());
                }
                desk.last_action = Some(Instant::now());
                Some(desk.controls.clone().try_lock_owned().map_err(|_| busy())?)
            };
            drop(desk);
            let result = crate::plugins::execute(command, control.as_deref_mut())
                .await
                .map_err(invalid)?;
            if let Some(t) = token
                && !endpoint
                    .shared
                    .lock()
                    .await
                    .phones
                    .get(t)
                    .is_some_and(|end| *end > Instant::now())
            {
                return Err(deny());
            }
            return Ok(Json(if fixed_desktop { json!({}) } else { result }));
        }
        (Method::POST, "run") => {
            if body["revision"] != desk.revision {
                return Err(fail(
                    StatusCode::CONFLICT,
                    "El panel cambió. Vuelve a intentarlo.",
                ));
            }
            if let Some(action) = desk.run(&body)? {
                // Serialize native changes without blocking refresh or revocation.
                let mut device = desk.controls.clone().try_lock_owned().map_err(|_| busy())?;
                drop(desk);
                device.execute(action).await.map_err(invalid)?;
                desk = endpoint.shared.lock().await;
                if !owner && !token.is_some_and(|t| desk.phones.contains_key(t)) {
                    return Err(deny());
                }
            }
        }
        _ => return Err(deny()),
    }
    let mut snapshot = desk.snapshot(owner);
    let mut shortcuts = Vec::new();
    let mut unavailable = Vec::new();
    if desk.catalog.bundled("obs") {
        if desk.panel_shortcut("obs", owner, token) {
            shortcuts.push("obs");
        } else if desk.obs_access(owner, token).is_err() {
            unavailable.push("obs");
        }
    }
    snapshot.0["panelShortcuts"] = json!(shortcuts);
    snapshot.0["unavailablePanels"] = json!(unavailable);
    snapshot.0["pluginGrantVersion"] = json!(desk.grant_version(token));
    let sensors = desk
        .board
        .all()
        .filter_map(|pad| {
            let key = desk
                .catalog
                .handler(pad)
                .strip_prefix("metric.")?
                .to_owned();
            Some((pad.id.clone(), key))
        })
        .collect::<Vec<_>>();
    drop(desk);
    let disk = sensors.iter().any(|(_, key)| *key == "disk");
    let net = sensors
        .iter()
        .any(|(_, key)| matches!(key.as_str(), "upload" | "download"));
    if !sensors.is_empty()
        && let Ok(Ok(metrics)) =
            tokio::task::spawn_blocking(move || crate::metrics::metrics(disk, net)).await
    {
        for (id, key) in sensors {
            if !metrics[&key].is_null() {
                snapshot["values"][id] = metrics[&key].clone();
            }
        }
    }
    Ok(snapshot)
}

fn interfaces() -> Vec<std::net::Ipv4Addr> {
    let mut ips: Vec<_> = if_addrs::get_if_addrs()
        .unwrap_or_default()
        .into_iter()
        .filter_map(|iface| match iface.ip() {
            std::net::IpAddr::V4(ip) if ip.is_private() => Some(ip),
            _ => None,
        })
        .collect();
    ips.sort_unstable();
    ips.dedup();
    ips
}
fn bind_lan(addr: SocketAddr) -> io::Result<tokio::net::TcpListener> {
    let listener = std::net::TcpListener::bind(addr)?;
    listener.set_nonblocking(true)?;
    tokio::net::TcpListener::from_std(listener)
}
pub async fn start_lan(shared: &Shared, port: u16) {
    let mut desk = shared.lock().await;
    for ip in interfaces() {
        let addr = SocketAddr::from((ip, port));
        match bind_lan(addr) {
            Ok(listener) => desk.attach(shared, addr, listener),
            Err(e) => eprintln!("No se pudo abrir {addr}: {e}"),
        }
    }
}
impl Desk {
    fn network(&self, local_port: u16) -> Value {
        json!({"interfaces":interfaces(),"active":self.addresses,"port":self.addresses.first().map(|a|a.port()).unwrap_or(local_port),"devices":self.phones.len()})
    }
    fn attach(&mut self, shared: &Shared, addr: SocketAddr, listener: tokio::net::TcpListener) {
        let endpoint = Endpoint {
            shared: shared.clone(),
            addr,
            epoch: self.epoch,
        };
        let app = crate::router(endpoint);
        let server = tokio::spawn(async move {
            if let Err(e) = axum::serve(listener, app).await {
                eprintln!("{addr}: {e}")
            }
        });
        self.servers.push((addr, server.abort_handle()));
        self.addresses.push(addr)
    }
    fn restrict_lan(&mut self, keep: Option<SocketAddr>) {
        // A new bind always advances the epoch, including when reusing an old address.
        if keep.is_none() {
            self.epoch = self.epoch.wrapping_add(1);
        }
        self.reset_phones();
        self.addresses.retain(|addr| Some(*addr) == keep);
        self.servers.retain(|(addr, server)| {
            if Some(*addr) == keep {
                return true;
            }
            server.abort();
            false
        });
    }
}
#[cfg(test)]
mod tests;
