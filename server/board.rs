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
}

#[derive(Serialize, Deserialize, Debug)]
pub struct Pad {
    pub id: String,
    label: String,
    pub action: Action,
    color: String,
    pub value: String,
}
#[derive(Serialize, Deserialize, Debug)]
pub struct Board {
    title: String,
    pub pads: Vec<Pad>,
}

impl Board {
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
        if self.title.is_empty() || self.title.encode_utf16().count() > 48 || self.pads.len() > 12 {
            return Err("Revisa el nombre y la cantidad de botones.");
        }
        let mut ids = HashSet::new();
        for pad in &mut self.pads {
            let id = &pad.id;
            if id.is_empty()
                || id.len() > 40
                || id == "constructor"
                || !id
                    .bytes()
                    .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
                || !ids.insert(id)
            {
                return Err("Identificador de botón inválido.");
            }
            pad.label = pad.label.trim().to_owned();
            if pad.label.is_empty()
                || pad.label.encode_utf16().count() > 36
                || !matches!(
                    pad.color.as_str(),
                    "#96edc9" | "#a4b5ff" | "#ffab98" | "#fbd384" | "#d4a6ff" | "#e8ecf4"
                )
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
                _ => pad.value.clear(),
            }
        }
        Ok(self)
    }
}
