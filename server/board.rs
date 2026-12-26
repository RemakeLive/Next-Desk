use serde::{Deserialize, Serialize};
use std::{collections::HashSet, fs, io, path::Path};
use tempfile::NamedTempFile;
use url::Url;

#[derive(Copy, Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Action {
    Mic,
    Mute,
    Up,
    Down,
    Previous,
    Play,
    Next,
    Timer,
    Counter,
    Fullscreen,
    Link,
    Copy,
    Page,
    Back,
    Reload,
    Blank,
    Clock,
    Disk,
    Upload,
    Download,
    Cpu,
    Ram,
    Color,
    Settings,
    Plugin,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct Pad {
    pub id: String,
    label: String,
    #[serde(default)]
    symbol: String,
    pub action: Action,
    color: String,
    pub value: String,
    #[serde(default = "empty_config")]
    pub config: serde_json::Value,
}
fn empty_config() -> serde_json::Value {
    serde_json::json!({})
}
#[derive(Serialize, Deserialize, Debug)]
pub struct Page {
    id: String,
    title: String,
    pads: Vec<Pad>,
}
#[derive(Serialize, Deserialize, Debug)]
pub struct Board {
    title: String,
    pub pads: Vec<Pad>,
    #[serde(default)]
    pages: Vec<Page>,
    #[serde(default = "columns")]
    columns: usize,
}

fn columns() -> usize {
    4
}
fn valid_id(id: &str) -> bool {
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
    pub fn load(path: &Path) -> io::Result<Self> {
        let bytes = match fs::read(path) {
            Ok(bytes) => bytes,
            Err(e) if e.kind() == io::ErrorKind::NotFound => {
                include_bytes!("default.json").to_vec()
            }
            Err(e) => return Err(e),
        };
        let board: Self = serde_json::from_slice(&bytes)?;
        board
            .validate()
            .map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e))
    }
    pub fn save(&self, path: &Path) -> io::Result<()> {
        let dir = path
            .parent()
            .filter(|p| !p.as_os_str().is_empty())
            .unwrap_or(Path::new("."));
        fs::create_dir_all(dir)?;
        let mut temp = NamedTempFile::new_in(dir)?;
        serde_json::to_writer_pretty(&mut temp, self)?;
        temp.as_file().sync_all()?;
        temp.persist(path)?;
        Ok(())
    }
    pub fn validate(mut self) -> Result<Self, &'static str> {
        self.title = self.title.trim().to_owned();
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
        let mut ids = HashSet::new();
        for pad in self
            .pads
            .iter_mut()
            .chain(self.pages.iter_mut().flat_map(|page| page.pads.iter_mut()))
        {
            if !valid_id(&pad.id) || !ids.insert(&pad.id) {
                return Err("Identificador de botón inválido.");
            }
            if pad.action != Action::Plugin {
                pad.config = empty_config()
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
            match pad.action {
                Action::Timer => {
                    if !pad.value.bytes().all(|b| b.is_ascii_digit())
                        || !matches!(pad.value.parse::<u32>(), Ok(1..=86400))
                    {
                        return Err("Elige entre 1 y 86 400 segundos.");
                    }
                }
                Action::Link => {
                    if !Url::parse(&pad.value)
                        .is_ok_and(|url| matches!(url.scheme(), "https" | "http") && url.has_host())
                    {
                        return Err("Usa un enlace HTTP o HTTPS.");
                    }
                }
                Action::Copy => {
                    if pad.value.trim().is_empty() {
                        return Err("Escribe el texto que quieres copiar.");
                    }
                }
                Action::Page => {
                    if !pages.contains(&pad.value) {
                        return Err("La página de destino ya no existe.");
                    }
                }
                Action::Plugin => crate::plugins::validate(pad)?,
                _ => pad.value.clear(),
            }
        }
        Ok(self)
    }
}
