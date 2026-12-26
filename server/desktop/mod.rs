mod keys;
#[cfg(target_os = "linux")]
mod linux;
#[cfg(target_os = "linux")]
use linux as os;
#[cfg(target_os = "macos")]
mod macos;
#[cfg(target_os = "macos")]
use macos as os;
#[cfg(windows)]
mod win;
#[cfg(windows)]
use win as os;

use serde_json::{Value, json};
use std::collections::BTreeMap;
type Result<T> = std::result::Result<T, &'static str>;
const INVALID: &str = "Revisa la aplicación, el atajo o el volumen.";
const ABSENT: &str = "La aplicación no está disponible.";
const MIX_ERROR: &str = "No se pudo acceder al mezclador de audio.";
const KEY_ERROR: &str = "Revisa los permisos de teclado del escritorio.";
#[derive(Clone, Debug, PartialEq)]
pub enum Command {
    Shortcut(Vec<String>),
    Launch(String),
    Sessions,
    Set(String, u8),
    Change(String, i32),
    Toggle(String),
}
pub fn supports(h: &str) -> bool {
    matches!(
        h,
        "desktop.key"
            | "desktop.launch"
            | "mixer.list"
            | "mixer.set"
            | "mixer.up"
            | "mixer.down"
            | "mixer.mute"
    )
}
pub fn parse(handler: &str, args: &Value, panel: bool) -> Result<Command> {
    let name = || {
        args["app"]
            .as_str()
            .filter(|s| !s.trim().is_empty() && s.len() <= 512 && !s.chars().any(char::is_control))
            .map(str::to_owned)
            .ok_or(INVALID)
    };
    let level = || {
        args["level"]
            .as_u64()
            .filter(|v| *v <= 100)
            .map(|v| v as u8)
            .ok_or(INVALID)
    };
    Ok(match handler {
        "desktop.key" if !panel => {
            Command::Shortcut(keys::parse(args["chord"].as_str().ok_or(INVALID)?)?)
        }
        "desktop.launch" if !panel => Command::Launch(name()?),
        "mixer.list" if panel => Command::Sessions,
        "mixer.set" => Command::Set(name()?, level()?),
        "mixer.up" => Command::Change(name()?, level()? as i32),
        "mixer.down" => Command::Change(name()?, -(level()? as i32)),
        "mixer.mute" => Command::Toggle(name()?),
        _ => return Err(INVALID),
    })
}
#[derive(serde::Serialize, Debug)]
struct Session {
    id: String,
    name: String,
    level: u8,
    muted: bool,
}
impl Command {
    fn update(&self, session: &Session) -> Result<(u8, bool)> {
        let (v, m) = match self {
            Self::Set(id, level) if *id == session.id => (*level, session.muted),
            Self::Change(id, delta) if *id == session.id => (
                (session.level as i32 + delta).clamp(0, 100) as u8,
                session.muted,
            ),
            Self::Toggle(id) if *id == session.id => (session.level, !session.muted),
            _ => return Err(ABSENT),
        };
        Ok((v, m))
    }
    fn target(&self) -> Option<&str> {
        match self {
            Self::Set(id, _) | Self::Change(id, _) | Self::Toggle(id) => Some(id),
            _ => None,
        }
    }
}
pub async fn apps() -> Result<Value> {
    let list = os::apps().await?;
    let mut items: Vec<_> = list
        .into_iter()
        .map(|(id, name)| json!({"id":id,"name":name}))
        .collect();
    items.sort_by_cached_key(|v| v["name"].as_str().unwrap_or_default().to_lowercase());
    Ok(json!(items))
}
pub async fn execute(cmd: Command) -> Result<Value> {
    match cmd {
        Command::Shortcut(keys) => os::send(&keys).await?,
        Command::Launch(id) => {
            if !os::apps().await?.contains_key(&id) {
                return Err(ABSENT);
            }
            os::launch(&id).await?
        }
        _ => return os::mix(&cmd).await.map(|items| json!(items)),
    }
    Ok(json!({}))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn saved_only_actions_and_volume_limits() {
        let args = json!({"app":"player","level":80,"chord":"Ctrl+Shift+K"});
        for h in ["desktop.key", "desktop.launch"] {
            assert!(parse(h, &args, true).is_err());
            assert!(parse(h, &args, false).is_ok());
        }
        assert!(parse("mixer.set", &json!({"app":"a","level":101}), true).is_err());
        let session = Session {
            id: "player".into(),
            name: "Player".into(),
            level: 70,
            muted: false,
        };
        for (op, result) in [
            ("mixer.set", (80, false)),
            ("mixer.up", (100, false)),
            ("mixer.down", (0, false)),
            ("mixer.mute", (70, true)),
        ] {
            assert_eq!(
                parse(op, &args, false).unwrap().update(&session).unwrap(),
                result
            );
        }
        assert!(Command::Toggle("other".into()).update(&session).is_err());
    }
}
