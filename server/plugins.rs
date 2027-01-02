pub mod manager;
use crate::{
    board::{Pad, valid_id},
    sonora,
};
use serde_json::{Value, json};
use std::{
    collections::BTreeMap,
    fs, io,
    path::{Path, PathBuf},
};
use url::Url;

const INVALID: &str = "Acción de plugin no registrada.";
type Check<T> = Result<T, &'static str>;
pub enum Request {
    Desktop(crate::desktop::Command),
    Sonora(Value),
    Obs {
        command: crate::obs::Command,
        legacy: bool,
    },
    Monitor,
    Serein(crate::serein::Command),
    Native(crate::controls::Action),
}

#[derive(Default)]
pub struct Registry {
    pub manifests: Vec<Value>,
    panels: BTreeMap<String, String>,
    entries: BTreeMap<String, (usize, usize)>,
    pub starter: Vec<u8>,
}

fn read(path: &Path, limit: u64) -> io::Result<String> {
    let meta = fs::symlink_metadata(path)?;
    if !meta.is_file() || meta.len() > limit {
        return Err(io::Error::other("Archivo de plugin no válido"));
    }
    fs::read_to_string(path)
}
fn text(v: &Value) -> bool {
    ["es", "en"]
        .iter()
        .all(|lang| v[*lang].as_str().is_some_and(|s| !s.trim().is_empty()))
}

impl Registry {
    // An installed panel can use a compiled bridge only after register()
    // verifies both its package and its component against this build.
    pub fn bundled(&self, id: &str) -> bool {
        id == "obs" && self.panels.contains_key(id)
    }

    pub fn panel(&self, id: &str) -> Option<Value> {
        let source = self.panels.get(id)?;
        Some(if self.bundled(id) {
            json!({"source":id, "precompiled":true})
        } else {
            json!({"source":source})
        })
    }

    pub fn installed() -> io::Result<Self> {
        #[cfg(test)]
        let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("plugins");
        #[cfg(not(test))]
        let dir = std::env::var_os("NEXT_DESK_PLUGINS")
            .map(PathBuf::from)
            .unwrap_or(std::env::current_exe()?.with_file_name("plugins"));
        Self::load(&dir)
    }
    pub fn load(dir: &Path) -> io::Result<Self> {
        let mut registry = Self::default();
        let mut dirs = fs::read_dir(dir)?.collect::<io::Result<Vec<_>>>()?;
        dirs.sort_by_key(|entry| entry.file_name());
        for entry in dirs {
            let folder = entry.path();
            if !entry.file_type()?.is_dir() || !folder.join("manifest.json").is_file() {
                continue;
            }
            let data: Value = serde_json::from_str(&read(&folder.join("manifest.json"), 262144)?)?;
            let panel = if data["panel"] == true {
                Some(read(&folder.join("Panel.vue"), 524288)?)
            } else {
                None
            };
            registry
                .register(data, panel)
                .map_err(|why| io::Error::other(format!("{}: {why}", folder.display())))?;
        }
        registry.starter = match read(&dir.join("default.json"), 4000000) {
            Ok(s) => s.into_bytes(),
            Err(e) if e.kind() == io::ErrorKind::NotFound => {
                br#"{"title":"Next Desk","pads":[]}"#.to_vec()
            }
            Err(e) => return Err(e),
        };
        Ok(registry)
    }
    fn register(&mut self, m: Value, source: Option<String>) -> Check<()> {
        let id = m["id"].as_str().filter(|id| valid_id(id)).ok_or(INVALID)?;
        if id == "obs" {
            let manifest: Value =
                serde_json::from_str(include_str!("../plugins/obs/manifest.json"))
                    .map_err(|_| INVALID)?;
            if m != manifest
                || m["precompile"] != true
                || source.as_deref().is_none_or(|s| {
                    !s.lines()
                        .eq(include_str!("../plugins/obs/Panel.vue").lines())
                })
            {
                return Err(INVALID);
            }
        } else if m.get("precompile").is_some() || m.get("deviceScopes").is_some() {
            return Err(INVALID);
        }
        if m["version"] != 1
            || m["panel"] != source.is_some()
            || m.get("description").is_some_and(|d| !text(d))
            || m.get("notice").is_some_and(|d| !text(d))
            || !text(&m["title"])
            || !m["panel"].is_boolean()
            || m.get("voiceSearch").is_some_and(|v| !v.is_boolean())
            || self.manifests.iter().any(|old| old["id"] == id)
            || !m["messages"]
                .as_object()
                .is_some_and(|msg| msg.values().all(text))
        {
            return Err(INVALID);
        }
        if matches!(id, "plugin" | "settings") || m.get("shortcut").is_some_and(|v| !text(v)) {
            return Err(INVALID);
        }
        let fields = m["fields"].as_object().ok_or(INVALID)?;
        for (key, f) in fields {
            if !text(&f["title"])
                || (f["widget"] == "search" && (f["type"] != "string" || f.get("enum").is_some()))
                // Typing must never execute a transport or other mutating command.
                || f.get("suggestions").is_some_and(|command| {
                    f["widget"] != "search" || m["panel"] != true ||
                    !m["actions"].as_array().is_some_and(|actions| actions.iter().any(|a|
                        command.is_string() && a["id"] == *command && a["internal"] == true
                        && a["handler"] == "sonora.search"))
                })
                || f.get("widget").is_some_and(|w| {
                    !matches!(
                        w.as_str(),
                        Some("application" | "shortcut" | "session" | "percent" | "search")
                    )
                })
                || matches!(key.as_str(), "__proto__" | "constructor" | "prototype")
                || !matches!(f["type"].as_str(), Some("integer" | "string"))
                || (f["type"] == "integer"
                    && !matches!((f["minimum"].as_u64(),f["maximum"].as_u64()),(Some(a),Some(b)) if a<=b && b<=9007199254740991))
                || (f.get("enum").is_some()
                    && !f["enum"]
                        .as_array()
                        .is_some_and(|list| list.iter().all(Value::is_string)))
            {
                return Err(INVALID);
            }
        }
        if let Some(s) = source {
            if self.entries.contains_key(id) {
                return Err(INVALID);
            }
            self.panels.insert(id.to_owned(), s);
        }
        for (index, a) in m["actions"].as_array().ok_or(INVALID)?.iter().enumerate() {
            let key = a["id"].as_str().ok_or(INVALID)?;
            if matches!(key, "plugin" | "settings")
                || (id != "obs" && (key == "obs" || key.starts_with("obs.")))
                || !key.split('.').all(valid_id)
                || !text(&a["title"])
                || a.get("description").is_some_and(|d| !text(d))
                || a.get("notice").is_some_and(|d| !text(d))
                || self.panels.contains_key(key)
                || self
                    .entries
                    .insert(key.to_owned(), (self.manifests.len(), index))
                    .is_some()
            {
                return Err(INVALID);
            }
            if let Some(k) = a.get("valueField")
                && (!k.is_string() || a["fields"] != json!([k]))
            {
                return Err(INVALID);
            }
            if let Some(list) = a.get("fields") {
                for k in list.as_array().ok_or(INVALID)? {
                    if !fields.contains_key(k.as_str().ok_or(INVALID)?) {
                        return Err(INVALID);
                    }
                }
            }
            let h = a["handler"].as_str().ok_or(INVALID)?;
            if h == "obs.control" {
                if id != "obs" || key != h || a["internal"] != true || a["fields"] != json!([]) {
                    return Err(INVALID);
                }
            } else if h == "view" {
                if m["panel"] != true {
                    return Err(INVALID);
                }
            } else if let Some(op) = h.strip_prefix("native.") {
                serde_json::from_value::<crate::controls::Action>(json!(op))
                    .map_err(|_| INVALID)?;
            } else if !(crate::desktop::supports(h)
                || sonora::supports(h)
                || crate::serein::Command::parse(h).is_some()
                || matches!(
                    h,
                    "obs.rpc"
                        | "monitor.read"
                        | "page"
                        | "back"
                        | "reload"
                        | "clock"
                        | "counter"
                        | "fullscreen"
                        | "blank"
                        | "timer"
                        | "link"
                        | "copy"
                        | "metric.cpu"
                        | "metric.gpu"
                        | "metric.vram"
                        | "metric.ram"
                        | "metric.disk"
                        | "metric.upload"
                        | "metric.download"
                ))
            {
                return Err(INVALID);
            }
            if h == "obs.rpc" && (id != "obs" || !crate::obs::allowed(&a["rpc"])) {
                return Err(INVALID);
            }
        }
        self.manifests.push(m);
        Ok(())
    }
    fn entry(&self, id: &str) -> Check<(&Value, &Value)> {
        let &(p, a) = self.entries.get(id).ok_or(INVALID)?;
        let manifest = &self.manifests[p];
        Ok((manifest, &manifest["actions"][a]))
    }
    pub fn handler(&self, pad: &Pad) -> &str {
        if self.panels.contains_key(&pad.action) {
            return "panel";
        }
        self.entry(&pad.action)
            .ok()
            .and_then(|(_, a)| a["handler"].as_str())
            .unwrap_or("")
    }
    pub fn panel_for<'a>(&'a self, pad: &'a Pad) -> Option<&'a str> {
        if self.panels.contains_key(&pad.action) {
            Some(&pad.action)
        } else if self.handler(pad) == "view" {
            self.entry(&pad.action).ok()?.0["id"].as_str()
        } else {
            None
        }
    }
    pub fn validate(&self, pad: &Pad) -> Check<()> {
        if self.panels.contains_key(&pad.action) {
            return if pad.config == json!({}) && pad.value.is_empty() {
                Ok(())
            } else {
                Err(INVALID)
            };
        }
        let (m, entry) = self.entry(&pad.action)?;
        if entry["internal"] == true {
            return Err(INVALID);
        }
        let mut args = pad.config.clone();
        if let Some(key) = entry["valueField"].as_str() {
            if args != json!({}) {
                return Err(INVALID);
            }
            args[key] = if m["fields"][key]["type"] == "integer" {
                json!(pad.value.parse::<u64>().map_err(|_| INVALID)?)
            } else {
                json!(pad.value)
            };
        }
        validate_fields(m, entry, &args)?;
        match self.handler(pad) {
            h if crate::desktop::supports(h) => crate::desktop::parse(h, &args, false).map(|_| ()),
            "timer" if !matches!(pad.value.parse::<u32>(), Ok(1..=86400)) => Err(INVALID),
            "link"
                if !Url::parse(&pad.value).is_ok_and(|url| {
                    matches!(url.scheme(), "https" | "http") && url.has_host()
                }) =>
            {
                Err(INVALID)
            }
            "copy" if pad.value.trim().is_empty() => Err(INVALID),
            _ => Ok(()),
        }
    }
    pub fn resolve(&self, pad: Option<&Pad>, body: &Value) -> Check<Request> {
        let (command, args, scope) = match pad {
            Some(p) if self.panel_for(p).is_none() => (p.action.as_str(), &p.config, None),
            _ => {
                let id = pad
                    .and_then(|p| self.panel_for(p))
                    .or_else(|| body["plugin"].as_str())
                    .ok_or(INVALID)?;
                if !self.panels.contains_key(id) {
                    return Err(INVALID);
                }
                (
                    body["command"].as_str().ok_or(INVALID)?,
                    &body["args"],
                    Some(id),
                )
            }
        };
        if body["command"] == "obs.control" && (scope != Some("obs") || body["plugin"] != "obs") {
            return Err(INVALID);
        }
        let (manifest, entry) = self.entry(command)?;
        if scope.is_some_and(|id| manifest["id"] != id)
            || (scope.is_none() && entry["internal"] == true)
        {
            return Err(INVALID);
        }
        if entry["handler"] == "obs.control" {
            return Ok(Request::Obs {
                command: serde_json::from_value(args.clone()).map_err(|_| INVALID)?,
                legacy: false,
            });
        }
        validate_fields(manifest, entry, args)?;
        match entry["handler"].as_str().ok_or(INVALID)? {
            h if crate::desktop::supports(h) => {
                crate::desktop::parse(h, args, scope.is_some()).map(Request::Desktop)
            }
            h if h.starts_with("sonora.") => sonora::request(h, args).map(Request::Sonora),
            "obs.rpc" if scope.is_none() => Ok(Request::Obs {
                command: crate::obs::Command::Call {
                    collection_epoch: None,
                    operation: entry["rpc"].as_str().ok_or(INVALID)?.to_owned(),
                    args: args.clone(),
                },
                legacy: true,
            }),
            h if h.starts_with("serein.") && args == &json!({}) => crate::serein::Command::parse(h)
                .map(Request::Serein)
                .ok_or(INVALID),
            h if scope.is_some() && h.starts_with("native.") && args == &json!({}) => {
                serde_json::from_value(json!(&h[7..]))
                    .map(Request::Native)
                    .map_err(|_| INVALID)
            }
            "monitor.read" if args == &json!({}) => Ok(Request::Monitor),
            _ => Err(INVALID),
        }
    }
}
fn validate_fields(manifest: &Value, entry: &Value, args: &Value) -> Check<()> {
    let fields = entry["fields"].as_array();
    for (key, val) in args.as_object().ok_or(INVALID)? {
        if !fields.is_some_and(|f| f.iter().any(|k| k == key)) {
            return Err(INVALID);
        }
        let spec = &manifest["fields"][key];
        let valid = match spec["type"].as_str() {
            Some("integer") => val.as_u64().is_some_and(|n| {
                n >= spec["minimum"].as_u64().unwrap_or_default()
                    && n <= spec["maximum"].as_u64().unwrap_or_default()
            }),
            Some("string") => val.as_str().is_some_and(|s| {
                !s.trim().is_empty()
                    && s.encode_utf16().count() as u64 <= spec["maxLength"].as_u64().unwrap_or(2048)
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
        if manifest["fields"][key.as_str().ok_or(INVALID)?]["required"] == true
            && args.get(key.as_str().ok_or(INVALID)?).is_none()
        {
            return Err(INVALID);
        }
    }
    Ok(())
}
pub async fn execute(
    req: Request,
    device: Option<&mut crate::controls::Device>,
) -> Result<Value, &'static str> {
    match req {
        Request::Desktop(cmd) => crate::desktop::execute(cmd).await,
        Request::Serein(op) => crate::serein::execute(op).await,
        Request::Native(action) => {
            device.ok_or(INVALID)?.execute(action).await?;
            Ok(json!({}))
        }
        Request::Sonora(body) => sonora::execute(body).await,
        Request::Obs { .. } => Err(INVALID), // Dispatched with the device grant in api.rs.
        Request::Monitor => tokio::task::spawn_blocking(|| crate::metrics::metrics(true, true))
            .await
            .map_err(|_| "Monitor no disponible.")?,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn pad(action: &str, config: Value) -> Pad {
        serde_json::from_value(json!({"action":action,"id":"test","label":"Test","color":"#96edc9","value":"","config":config})).unwrap()
    }
    #[test]
    fn saved_actions_are_authoritative() {
        let registry = Registry::installed().unwrap();
        let saved = pad(
            "sonora.search-play",
            json!({"text":"Example","kind":"song"}),
        );
        let fake = json!({"plugin":"obs","command":"obs.start-stream","args":{"text":"Changed"}});
        let Request::Sonora(wire) = registry.resolve(Some(&saved), &fake).unwrap() else {
            panic!()
        };
        assert_eq!(
            wire,
            json!({"queue":{"play":[{"search":{"text":"Example","kind":"song"}}]}})
        );
        assert!(
            registry
                .resolve(Some(&pad("sonora", json!({}))), &fake)
                .is_err()
        );
        assert!(registry.resolve(None, &fake).is_err());
        assert!(registry.validate(&pad("sonora.queue", json!({}))).is_err());
        assert!(
            registry
                .validate(&pad(
                    "sonora.search-add",
                    json!({"kind":"song","text":"a","position":0})
                ))
                .is_err()
        );
        assert!(
            registry
                .validate(&pad("sonora.play", json!({"path":"/file"})))
                .is_err()
        );
    }
    #[test]
    fn obs_actions_and_fields_are_registered() {
        let registry = Registry::installed().unwrap();
        let catalog = registry
            .manifests
            .iter()
            .find(|m| m["id"] == "obs")
            .unwrap()["actions"]
            .as_array()
            .unwrap();
        let legacy = catalog
            .iter()
            .filter(|cmd| cmd["handler"] == "obs.rpc")
            .collect::<Vec<_>>();
        assert_eq!(legacy.len(), 14);
        for cmd in legacy {
            let args = match cmd["id"].as_str().unwrap() {
                "obs.scene" => json!({"sceneName":"Example"}),
                "obs.hotkey" => json!({"hotkeyName":"Test"}),
                _ => json!({}),
            };
            let saved = pad(cmd["id"].as_str().unwrap(), args.clone());
            registry.validate(&saved).unwrap();
            let Request::Obs {
                command:
                    crate::obs::Command::Call {
                        operation,
                        args: saved_args,
                        collection_epoch: None,
                    },
                legacy: true,
            } = registry
                .resolve(Some(&saved), &json!({"command":"sonora.next"}))
                .unwrap()
            else {
                panic!()
            };
            assert_eq!(cmd["rpc"], operation);
            assert_eq!(saved_args, args);
        }
        assert!(registry.validate(&pad("obs.scene", json!({}))).is_err());
        assert!(
            registry
                .validate(&pad("obs.scene", json!({"sceneName":"a","password":"a"})))
                .is_err()
        );
    }

    #[test]
    fn obs_control_is_internal_typed_and_bound_to_its_own_panel() {
        let registry = Registry::installed().unwrap();
        let page = pad("obs", json!({}));
        registry.validate(&page).unwrap();
        assert!(registry.validate(&pad("obs.control", json!({}))).is_err());
        let mut body =
            json!({"plugin":"obs","command":"obs.control","args":{"op":"events","after":7}});
        assert!(matches!(
            registry.resolve(Some(&page), &body),
            Ok(Request::Obs {
                command: crate::obs::Command::Events {
                    after: 7,
                    wait_ms: 0
                },
                legacy: false
            })
        ));
        for action in ["sonora", "obs.start-stream"] {
            assert!(
                registry
                    .resolve(Some(&pad(action, json!({}))), &body)
                    .is_err()
            );
        }
        body["plugin"] = json!("sonora");
        assert!(registry.resolve(Some(&page), &body).is_err());
        body["plugin"] = json!("obs");
        body["args"] = json!({"op":"call","requestType":"GetStats"});
        assert!(registry.resolve(Some(&page), &body).is_err());
        body["command"] = json!("obs.start-stream");
        body["args"] = json!({});
        assert!(registry.resolve(Some(&page), &body).is_err());
    }

    #[test]
    fn untrusted_packages_cannot_register_the_compiled_bridge() {
        let mut manifest: Value =
            serde_json::from_str(include_str!("../plugins/obs/manifest.json")).unwrap();
        let source = include_str!("../plugins/obs/Panel.vue");
        let register =
            |m: &Value, panel: &str| Registry::default().register(m.clone(), Some(panel.into()));
        assert!(register(&manifest, source).is_ok());
        assert!(register(&manifest, "<template>forged</template>").is_err());
        manifest["title"]["en"] = json!("forged");
        assert!(register(&manifest, source).is_err());
        let title = json!({"en":"Test","es":"Prueba"});
        let mut other = json!({"id":"other","version":1,"title":title,"panel":true,
            "messages":{},"fields":{},"actions":[],"precompile":true});
        assert!(register(&other, source).is_err());
        other.as_object_mut().unwrap().remove("precompile");
        other["deviceScopes"] = json!([{"id":"read","title":title}]);
        assert!(register(&other, source).is_err());
        other.as_object_mut().unwrap().remove("deviceScopes");
        for (id, handler) in [
            ("other.action", "obs.control"),
            ("other.action", "obs.rpc"),
            ("obs.control", "clock"),
        ] {
            other["actions"] = json!([{"id":id,"title":title,"handler":handler,"fields":[],
                "internal":true,"rpc":"StartRecord"}]);
            assert!(register(&other, source).is_err());
        }
    }
}

#[test]
fn empty_catalog_has_no_implicit_actions_or_starter_pads() {
    let root = tempfile::tempdir().unwrap();
    let catalog = Registry::load(root.path()).unwrap();
    assert!(catalog.entries.is_empty() && catalog.panels.is_empty());
    assert!(
        serde_json::from_slice::<crate::board::Board>(&catalog.starter)
            .unwrap()
            .pads
            .is_empty()
    );
    assert!(catalog.entry("mic").is_err());
    assert!(catalog.entry("timer").is_err());
}

#[test]
fn rejects_ambiguous_action_ids_and_unknown_fields() {
    let root = tempfile::tempdir().unwrap();
    let name = json!({"es":"Prueba","en":"Test"});
    let mut manifest = json!({"id":"demo","version":1,"panel":false,"messages":{},"title":name,"fields":{},"actions":[{"id":"sample","title":name,"handler":"clock"}]});
    let folder = root.path().join("demo");
    fs::create_dir(&folder).unwrap();
    let write = |m: &Value| fs::write(folder.join("manifest.json"), m.to_string()).unwrap();
    write(&manifest);
    assert!(Registry::load(root.path()).unwrap().entry("sample").is_ok());
    let duplicate = manifest["actions"][0].clone();
    manifest["actions"].as_array_mut().unwrap().push(duplicate);
    write(&manifest);
    assert!(Registry::load(root.path()).is_err());
    manifest["actions"][1]["id"] = json!("other");
    manifest["actions"][1]["fields"] = json!(["missing"]);
    write(&manifest);
    assert!(Registry::load(root.path()).is_err());
}

#[test]
fn editor_suggestions_cannot_trigger_playback() {
    let mut manifest: Value =
        serde_json::from_str(include_str!("../plugins/sonora/manifest.json")).unwrap();
    assert!(
        Registry::default()
            .register(manifest.clone(), Some(String::new()))
            .is_ok()
    );
    for id in ["sonora.play", "sonora.search-play", "unknown"] {
        manifest["fields"]["text"]["suggestions"] = json!(id);
        assert!(
            Registry::default()
                .register(manifest.clone(), Some(String::new()))
                .is_err()
        );
    }
}
