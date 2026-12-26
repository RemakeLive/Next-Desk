use super::*;
use crate::controls::command;
use std::{fs, path::PathBuf};
pub(super) async fn apps() -> Result<BTreeMap<String, String>> {
    tokio::task::spawn_blocking(|| {
        let mut roots = vec![
            PathBuf::from("/Applications"),
            "/System/Applications".into(),
            "/System/Applications/Utilities".into(),
            "/Applications/Utilities".into(),
        ];
        if let Some(home) = std::env::home_dir() {
            roots.push(home.join("Applications"))
        }
        let mut result = BTreeMap::new();
        for root in roots {
            let Ok(files) = fs::read_dir(root) else {
                continue;
            };
            for file in files.flatten() {
                let path = file.path();
                if path.extension().is_some_and(|ext| ext == "app")
                    && path.is_dir()
                    && let Some(name) = path.file_stem().and_then(|v| v.to_str())
                {
                    result.insert(path.to_string_lossy().into_owned(), name.to_owned());
                }
            }
        }
        result
    })
    .await
    .map_err(|_| ABSENT)
}
pub(super) async fn launch(id: &str) -> Result<()> {
    command("/usr/bin/open", &[id], ABSENT).await.map(|_| ())
}
pub(super) async fn send(chord: &[String]) -> Result<()> {
    let (key, mods) = chord.split_last().ok_or(INVALID)?;
    let modifiers = mods
        .iter()
        .map(|s| match s.as_str() {
            "ctrl" => "control down",
            "shift" => "shift down",
            "alt" => "option down",
            _ => "command down",
        })
        .collect::<Vec<_>>()
        .join(", ");
    let script = format!(
        "tell application \"System Events\" to key code {} using {{{modifiers}}}",
        keys::code(key).ok_or(INVALID)?.2
    );
    command("/usr/bin/osascript", &["-e", &script], KEY_ERROR)
        .await
        .map(|_| ())
}
// Only talk to running players that expose a volume through Apple Events.
static SAVED: tokio::sync::Mutex<BTreeMap<String, u8>> =
    tokio::sync::Mutex::const_new(BTreeMap::new());
pub(super) async fn mix(cmd: &Command) -> Result<Vec<Session>> {
    let mut saved = SAVED.lock().await;
    let mut result = vec![];
    let mut changed = false;
    let processes = command("/bin/ps", &["-A", "-o", "comm="], MIX_ERROR).await?;
    for id in ["Music", "Spotify"] {
        if !processes
            .lines()
            .any(|line| line.rsplit('/').next() == Some(id))
        {
            saved.remove(id);
            continue;
        }
        let tell = format!("tell application \"{id}\" to");
        let level = command(
            "/usr/bin/osascript",
            &["-e", &format!("{tell} get sound volume")],
            MIX_ERROR,
        )
        .await?
        .parse::<u8>()
        .map_err(|_| MIX_ERROR)?;
        if level != 0 {
            saved.remove(id);
        }
        let mut item = Session {
            id: id.to_owned(),
            name: id.to_owned(),
            level: saved.get(id).copied().unwrap_or(level),
            muted: saved.contains_key(id),
        };
        if cmd.target() == Some(id) {
            let (level, mute) = cmd.update(&item)?;
            let value = if mute { 0 } else { level };
            command(
                "/usr/bin/osascript",
                &["-e", &format!("{tell} set sound volume to {value}")],
                MIX_ERROR,
            )
            .await?;
            if mute {
                saved.insert(id.to_owned(), level);
            } else {
                saved.remove(id);
            }
            item.level = level;
            item.muted = mute;
            changed = true;
        }
        result.push(item);
    }
    if cmd.target().is_some() && !changed {
        return Err(ABSENT);
    }
    Ok(result)
}
