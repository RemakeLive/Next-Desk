use serde::{Deserialize, Serialize};
use std::{
    collections::{BTreeMap, HashSet},
    fs, io,
    path::Path,
};
use tempfile::NamedTempFile;

use crate::plugins::Registry;
#[derive(Serialize, Deserialize, Debug)]
pub struct Pad {
    pub id: String,
    label: String,
    #[serde(default)]
    symbol: String,
    #[serde(default, rename = "imageId", skip_serializing_if = "String::is_empty")]
    image_id: String,
    pub action: String,
    color: String,
    #[serde(default)]
    pub value: String,
    #[serde(default = "empty_config")]
    pub config: serde_json::Value,
}
fn empty_config() -> serde_json::Value {
    serde_json::json!({})
}
#[derive(Serialize, Deserialize, Debug)]
#[serde(rename_all = "lowercase")]
enum PageKind {
    Page,
    Folder,
}
#[derive(Serialize, Deserialize, Debug)]
pub struct Page {
    #[serde(default)]
    kind: Option<PageKind>,
    id: String,
    title: String,
    #[serde(default, rename = "settingsIndex")]
    settings_index: Option<usize>,
    pads: Vec<Pad>,
}
#[derive(Serialize, Deserialize, Debug)]
pub struct Board {
    title: String,
    #[serde(default, rename = "settingsIndex")]
    settings_index: Option<usize>,
    pub pads: Vec<Pad>,
    #[serde(default)]
    pages: Vec<Page>,
    #[serde(default = "columns")]
    columns: usize,
    // Serve images separately so polling the board never retransmits PNGs.
    #[serde(default, skip_serializing)]
    pub icons: BTreeMap<String, String>,
}

fn columns() -> usize {
    4
}
pub fn valid_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 40
        && id != "constructor"
        && id
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
}
impl Board {
    pub fn all(&self) -> impl Iterator<Item = &Pad> {
        self.pads
            .iter()
            .chain(self.pages.iter().flat_map(|p| p.pads.iter()))
    }
    pub fn load(path: &Path, registry: &Registry) -> io::Result<Self> {
        let bytes = match fs::read(path) {
            Ok(bytes) => bytes,
            Err(e) if e.kind() == io::ErrorKind::NotFound => registry.starter.clone(),
            Err(e) => return Err(e),
        };
        let board: Self = serde_json::from_slice(&bytes)?;
        board
            .validate(registry)
            .map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e))
    }
    pub fn save(&self, path: &Path) -> io::Result<()> {
        let dir = path
            .parent()
            .filter(|p| !p.as_os_str().is_empty())
            .unwrap_or(Path::new("."));
        fs::create_dir_all(dir)?;
        let mut temp = NamedTempFile::new_in(dir)?;
        let mut data = serde_json::to_value(self)?;
        if !self.icons.is_empty() {
            data["icons"] = serde_json::to_value(&self.icons)?;
        }
        serde_json::to_writer_pretty(&mut temp, &data)?;
        temp.as_file().sync_all()?;
        temp.persist(path)?;
        Ok(())
    }
    pub fn validate(mut self, registry: &Registry) -> Result<Self, &'static str> {
        self.title = self.title.trim().to_owned();
        let reserve = |pads: &mut Vec<Pad>, index: &mut Option<usize>| {
            let legacy_settings =
                |p: &Pad| p.action == "settings" || (p.action == "plugin" && p.value == "settings");
            if let Some(i) = pads.iter().position(legacy_settings) {
                *index = Some(i)
            }
            pads.retain(|p| !legacy_settings(p));
            if let Some(i) = index {
                *i = (*i).min(pads.len())
            }
        };
        reserve(&mut self.pads, &mut self.settings_index);
        for page in &mut self.pages {
            reserve(&mut page.pads, &mut page.settings_index)
        }

        if self.title.is_empty()
            || self.title.encode_utf16().count() > 48
            || self.pads.len() > 32
            || self.pages.len() > 15
            || !(2..=8).contains(&self.columns)
        {
            return Err("Revisa el nombre y la cantidad de botones.");
        }
        let mut pages = HashSet::from(["home".to_owned()]);
        for page in &mut self.pages {
            page.title = page.title.trim().to_owned();
            if !valid_id(&page.id)
                || !pages.insert(page.id.clone())
                || page.title.is_empty()
                || page.title.encode_utf16().count() > 48
                || page.pads.len() > 32
            {
                return Err("Página inválida.");
            }
        }
        let mut linked = HashSet::new();
        let mut used = HashSet::new();
        let mut ids = HashSet::new();
        for pad in self
            .pads
            .iter_mut()
            .chain(self.pages.iter_mut().flat_map(|page| page.pads.iter_mut()))
        {
            if !valid_id(&pad.id) || !ids.insert(&pad.id) {
                return Err("Identificador de botón inválido.");
            }
            if pad.action == "plugin" {
                pad.action = std::mem::take(&mut pad.value);
            }
            pad.label = pad.label.trim().to_owned();
            if pad.symbol.encode_utf16().count() > 8
                || pad.label.is_empty()
                || pad.label.encode_utf16().count() > 36
                || pad.color.len() != 7
                || !pad.color.starts_with('#')
                || !pad.color.as_bytes()[1..].iter().all(u8::is_ascii_hexdigit)
                || pad.value.encode_utf16().count() > 2048
            {
                return Err("Revisa la etiqueta, el color y el valor.");
            }
            if !pad.image_id.is_empty() {
                if !self.icons.contains_key(&pad.image_id) {
                    return Err("Missing icon.");
                }
                used.insert(pad.image_id.clone());
            }
            registry.validate(pad)?;
            if registry.handler(pad) == "page" {
                if !pages.contains(&pad.value) {
                    return Err("La página de destino ya no existe.");
                }
                linked.insert(pad.value.clone());
            }
        }
        // Legacy boards used one list for pages and folders. Preserve explicit
        // kinds so adding a shortcut to a root page never removes it from paging.
        for page in &mut self.pages {
            page.kind.get_or_insert(if linked.contains(&page.id) {
                PageKind::Folder
            } else {
                PageKind::Page
            });
        }
        self.icons.retain(|key, _| used.contains(key));
        if self.icons.values().map(String::len).sum::<usize>() > 2 * 1024 * 1024 {
            return Err("Icon library exceeds 2 MiB.");
        }
        for (key, data) in &self.icons {
            if crate::icons::register(data)? != *key {
                return Err("Invalid icon ID.");
            }
        }
        Ok(self)
    }
}
