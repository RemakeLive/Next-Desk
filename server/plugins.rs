use crate::{board::Pad, sonora};
use serde_json::{Value, json};
use std::{
    sync::{LazyLock, Mutex},
    time::{Duration, Instant},
};
use sysinfo::System;

static MANIFESTS: LazyLock<Vec<Value>> = LazyLock::new(|| {
    [
        include_str!("../plugins/sonora/manifest.json"),
        include_str!("../plugins/monitor/manifest.json"),
        include_str!("../plugins/obs/manifest.json"),
    ]
    .iter()
    .map(|s| serde_json::from_str(s).expect("bundled manifest"))
    .collect()
});
const INVALID: &str = "Acción de plugin no registrada.";

pub enum Request {
    Sonora(Value),
    Obs(Value),
    Monitor,
}
fn manifest(id: &str) -> Option<&'static Value> {
    MANIFESTS.iter().find(|p| p["id"] == id)
}

pub fn validate(pad: &Pad) -> Result<(), &'static str> {
    if manifest(&pad.value).is_some_and(|m| m["panel"] == true) {
        return if pad.config == json!({}) {
            Ok(())
        } else {
            Err(INVALID)
        };
    }
    let Some((namespace, _)) = pad.value.split_once('.') else {
        return Err(INVALID);
    };
    let m = manifest(namespace).ok_or(INVALID)?;
    if !m["actions"]
        .as_array()
        .unwrap()
        .iter()
        .any(|a| a["id"] == pad.value && a["internal"] != true)
    {
        return Err(INVALID);
    }
    request(namespace, &pad.value, &pad.config).map(|_| ())
}

pub fn resolve(pad: Option<&Pad>, body: &Value) -> Result<Request, &'static str> {
    if let Some(p) = pad
        && manifest(&p.value).is_none()
    {
        let namespace = p.value.split_once('.').ok_or(INVALID)?.0;
        return request(namespace, &p.value, &p.config);
    }
    let namespace = pad
        .map(|p| p.value.as_str())
        .or_else(|| body["plugin"].as_str())
        .ok_or(INVALID)?;
    if !manifest(namespace).is_some_and(|m| m["panel"] == true) {
        return Err(INVALID);
    }
    request(
        namespace,
        body["command"].as_str().ok_or(INVALID)?,
        &body["args"],
    )
}
fn request(namespace: &str, command: &str, args: &Value) -> Result<Request, &'static str> {
    let manifest = manifest(namespace).ok_or(INVALID)?;
    let entry = manifest["actions"]
        .as_array()
        .unwrap()
        .iter()
        .find(|a| a["id"] == command)
        .ok_or(INVALID)?;
    let fields = entry["fields"].as_array();
    for (key, val) in args.as_object().ok_or(INVALID)? {
        if !fields.is_some_and(|f| f.iter().any(|k| k == key)) {
            return Err(INVALID);
        }
        let spec = &manifest["fields"][key];
        let valid = match spec["type"].as_str() {
            Some("integer") => val.as_u64().is_some_and(|n| {
                n >= spec["minimum"].as_u64().unwrap() && n <= spec["maximum"].as_u64().unwrap()
            }),
            Some("string") => val.as_str().is_some_and(|s| {
                !s.trim().is_empty()
                    && s.encode_utf16().count() as u64 <= spec["maxLength"].as_u64().unwrap_or(64)
                    && spec["enum"]
                        .as_array()
                        .is_none_or(|list| list.contains(val))
            }),
            _ => false,
        };
        if !valid {
            return Err(INVALID);
        }
    }
    for key in fields.into_iter().flatten() {
        if manifest["fields"][key.as_str().unwrap()]["required"] == true
            && args.get(key.as_str().unwrap()).is_none()
        {
            return Err(INVALID);
        }
    }
    match namespace {
        "sonora" => sonora::request(command, args).map(Request::Sonora),
        "obs" => Ok(Request::Obs(
            json!({"requestType":entry["rpc"],"requestData":args,"requestId":"next-desk"}),
        )),
        "monitor" if command == "monitor.read" && args == &json!({}) => Ok(Request::Monitor),
        _ => Err(INVALID),
    }
}

struct Metrics {
    system: System,
    updated: Option<Instant>,
}
pub fn metrics() -> Result<Value, &'static str> {
    static METRICS: LazyLock<Mutex<Metrics>> = LazyLock::new(|| {
        Mutex::new(Metrics {
            system: System::new(),
            updated: None,
        })
    });
    let mut state = METRICS.lock().map_err(|_| "Monitor no disponible.")?;
    if state
        .updated
        .is_none_or(|t| t.elapsed() >= Duration::from_secs(1))
    {
        state.system.refresh_cpu_usage();
        state.system.refresh_memory();
        state.updated = Some(Instant::now());
    }
    let sys = &state.system;
    let gib = |n: u64| ((n as f64 / 1073741824.) * 10.).round() / 10.;
    Ok(
        json!({"cpu":sys.global_cpu_usage().round() as u32,"ram":100*sys.used_memory()/sys.total_memory().max(1),
    "total":gib(sys.total_memory()),"used":gib(sys.used_memory()),"uptime":System::uptime()}),
    )
}
pub async fn execute(req: Request) -> Result<Value, &'static str> {
    match req {
        Request::Sonora(body) => sonora::execute(body).await,
        Request::Obs(body) => crate::obs::execute(body).await,
        Request::Monitor => tokio::task::spawn_blocking(metrics)
            .await
            .map_err(|_| "Monitor no disponible.")?,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn pad(action: &str, config: Value) -> Pad {
        serde_json::from_value(json!({"action":"plugin","id":"test","label":"Test","color":"#96edc9","value":action,"config":config})).unwrap()
    }
    #[test]
    fn saved_actions_are_authoritative() {
        let saved = pad(
            "sonora.search-play",
            json!({"text":"Example","kind":"song"}),
        );
        let fake = json!({"plugin":"obs","command":"obs.start-stream","args":{"text":"Changed"}});
        let Request::Sonora(wire) = resolve(Some(&saved), &fake).unwrap() else {
            panic!()
        };
        assert_eq!(
            wire,
            json!({"queue":{"play":[{"search":{"text":"Example","kind":"song"}}]}})
        );
        assert!(resolve(Some(&pad("sonora", json!({}))), &fake).is_err());
        assert!(resolve(None, &fake).is_err());
        assert!(validate(&pad("sonora.queue", json!({}))).is_err());
        assert!(
            validate(&pad(
                "sonora.search-add",
                json!({"kind":"song","text":"a","position":0})
            ))
            .is_err()
        );
        assert!(validate(&pad("sonora.play", json!({"path":"/file"}))).is_err());
    }
    #[test]
    fn obs_actions_and_fields_are_registered() {
        let catalog = manifest("obs").unwrap()["actions"].as_array().unwrap();
        assert_eq!(catalog.len(), 14);
        for cmd in catalog {
            let args = match cmd["id"].as_str().unwrap() {
                "obs.scene" => json!({"sceneName":"Example"}),
                "obs.hotkey" => json!({"hotkeyName":"Test"}),
                _ => json!({}),
            };
            let saved = pad(cmd["id"].as_str().unwrap(), args.clone());
            validate(&saved).unwrap();
            let Request::Obs(wire) =
                resolve(Some(&saved), &json!({"command":"sonora.next"})).unwrap()
            else {
                panic!()
            };
            assert_eq!(wire["requestType"], cmd["rpc"]);
            assert_eq!(wire["requestData"], args);
        }
        assert!(validate(&pad("obs.scene", json!({}))).is_err());
        assert!(validate(&pad("obs.scene", json!({"sceneName":"a","password":"a"}))).is_err());
    }
}
