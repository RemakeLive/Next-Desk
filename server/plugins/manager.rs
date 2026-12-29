// Web installs are data, separate from the operator's plugin directory.
// Never unpack files or accept arbitrary host capabilities from uploaded JSON.
use super::*;
use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;
#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Package {
    manifest: Value,
    panel: Option<String>,
}
#[derive(Default, Serialize, Deserialize)]
pub struct Store {
    packages: BTreeMap<String, Package>,
    disabled: BTreeSet<String>,
}
const BAD: &str = "Paquete inválido o permiso no admitido.";
const DUPLICATE: &str = "Ese identificador ya está instalado.";
fn path(board: &Path) -> PathBuf {
    board.with_added_extension("plugins.json")
}
impl Store {
    pub fn load(board: &Path) -> io::Result<Self> {
        match read(&path(board), 8 * 1024 * 1024) {
            Ok(data) => Ok(serde_json::from_str(&data)?),
            Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(Self::default()),
            Err(e) => Err(e),
        }
    }
    pub fn save(&self, board: &Path) -> io::Result<()> {
        let bytes = serde_json::to_vec(self)?;
        if bytes.len() > 8 * 1024 * 1024 {
            return Err(io::Error::other(BAD));
        }
        let dest = path(board);
        let dir = dest.parent().unwrap_or(Path::new("."));
        fs::create_dir_all(dir)?;
        let mut file = tempfile::NamedTempFile::new_in(dir)?;
        std::io::Write::write_all(&mut file, &bytes)?;
        file.as_file().sync_all()?;
        file.persist(dest)?;
        Ok(())
    }
    pub fn change(&mut self, body: &Value) -> Check<()> {
        let id = body["id"].as_str().filter(|s| valid_id(s)).ok_or(BAD)?;
        match body["op"].as_str() {
            Some("install") => {
                if self.packages.contains_key(id) {
                    return Err(DUPLICATE);
                }
                let p: Package =
                    serde_json::from_value(body["package"].clone()).map_err(|_| BAD)?;
                if p.manifest["id"] != id || self.packages.len() >= 64 {
                    return Err(BAD);
                }
                self.packages.insert(id.to_owned(), p);
            }
            Some("remove") if self.packages.remove(id).is_some() => {
                self.disabled.remove(id);
            }
            Some("enable") if self.disabled.remove(id) => {}
            Some("disable") if self.disabled.insert(id.to_owned()) => {}
            _ => return Err(BAD),
        }
        Ok(())
    }
    pub fn build(&self) -> Check<(Registry, Value)> {
        let mut all = Registry::installed().map_err(|e| {
            eprintln!("{e}");
            "Revisa los manifiestos o sus componentes Vue."
        })?;
        for (id, p) in &self.packages {
            let m = &p.manifest;
            if all.manifests.iter().any(|old| old["id"] == *id) {
                return Err(DUPLICATE);
            }
            if id == "obs"
                || m.get("precompile").is_some()
                || m.get("deviceScopes").is_some()
                || m["id"] != *id
                || m["panel"] != p.panel.is_some()
                || p.panel
                    .as_ref()
                    .is_some_and(|s| s.trim().is_empty() || s.len() > 524288)
                || m.to_string().len() > 262144
                || !m["actions"].as_array().is_some_and(|actions| {
                    (p.panel.is_some() || !actions.is_empty())
                        && actions.iter().all(|a| {
                            matches!(
                                a["handler"].as_str(),
                                Some(
                                    "view"
                                        | "blank"
                                        | "counter"
                                        | "clock"
                                        | "timer"
                                        | "metric.cpu"
                                        | "metric.gpu"
                                        | "metric.vram"
                                        | "metric.disk"
                                        | "metric.ram"
                                        | "metric.upload"
                                        | "metric.download"
                                        | "monitor.read"
                                )
                            )
                        })
                })
            {
                return Err(BAD);
            }
            all.register(m.clone(), p.panel.clone())?;
        }
        let mut active = Registry {
            starter: all.starter,
            ..Default::default()
        };
        let mut info = vec![];
        for m in all.manifests {
            let id = m["id"].as_str().ok_or(BAD)?;
            let disabled = self.disabled.contains(id);
            info.push(json!({"id":id,"title":m["title"],"icon":m["icon"],"panel":m["panel"],"actions":m["actions"].as_array().unwrap().len(),"installed":self.packages.contains_key(id),"disabled":disabled}));
            if !disabled {
                let source = all.panels.remove(id);
                active.register(m, source)?;
            }
        }
        Ok((active, Value::Array(info)))
    }
}
#[test]
fn packages_roundtrip_without_desktop_access() {
    let dir = tempfile::tempdir().unwrap();
    let board = dir.path().join("desk.json");
    let mut store = Store::load(&board).unwrap();
    let title = json!({"es":"Hora","en":"Time"});
    let mut payload = json!({"op":"install","id":"sample","package":{"manifest":{"id":"sample","version":1,"panel":false,"messages":{},"fields":{},"title":title,"actions":[{"id":"sample.time","handler":"clock","title":title}]}}});
    store.change(&payload).unwrap();
    assert!(store.change(&payload).is_err());
    store.save(&board).unwrap();
    let mut store = Store::load(&board).unwrap();
    assert!(store.build().unwrap().0.entry("sample.time").is_ok());
    store
        .change(&json!({"op":"disable","id":"sample"}))
        .unwrap();
    assert!(store.build().unwrap().0.entry("sample.time").is_err());
    store.change(&json!({"op":"remove","id":"sample"})).unwrap();
    payload["package"]["manifest"]["actions"][0]["handler"] = json!("desktop.launch");
    store.change(&payload).unwrap();
    assert!(store.build().is_err());
}
