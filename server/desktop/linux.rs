use super::*;
use crate::controls::command;
use ashpd::desktop::{
    Session as PortalSession,
    remote_desktop::{DeviceType, KeyState, RemoteDesktop, SelectDevicesOptions},
};
use std::{env, fs, path::PathBuf};

type Keyboard = (RemoteDesktop, PortalSession<RemoteDesktop>);
static PORTAL: tokio::sync::Mutex<Option<Keyboard>> = tokio::sync::Mutex::const_new(None);
async fn authorize() -> ashpd::Result<Keyboard> {
    let proxy = RemoteDesktop::new().await?;
    let session = proxy.create_session(Default::default()).await?;
    proxy
        .select_devices(
            &session,
            SelectDevicesOptions::default().set_devices(Some(DeviceType::Keyboard.into())),
        )
        .await?
        .response()?;
    proxy
        .start(&session, None, Default::default())
        .await?
        .response()?;
    Ok((proxy, session))
}
pub(super) async fn send(chord: &[String]) -> Result<()> {
    let codes = chord
        .iter()
        .map(|k| keys::code(k).unwrap().0)
        .collect::<Vec<_>>();
    if env::var("XDG_SESSION_TYPE").as_deref() != Ok("wayland")
        && env::var_os("WAYLAND_DISPLAY").is_none()
    {
        let combo = chord
            .iter()
            .map(|k| match k.as_str() {
                "ctrl" => "Control_L".into(),
                "shift" => "Shift_L".into(),
                "alt" => "Alt_L".into(),
                "meta" => "Super_L".into(),
                "enter" => "Return".into(),
                "space" => "space".into(),
                "backspace" => "BackSpace".into(),
                "pageup" => "Page_Up".into(),
                "pagedown" => "Page_Down".into(),
                s if s.len() == 1 => s.into(),
                s => s[..1].to_ascii_uppercase() + &s[1..],
            })
            .collect::<Vec<String>>()
            .join("+");
        return command("xdotool", &["key", &combo], "Se necesita xdotool en X11.")
            .await
            .map(|_| ());
    }
    let mut guard = PORTAL.lock().await;
    if guard.is_none() {
        *guard = Some(
            tokio::time::timeout(std::time::Duration::from_secs(45), authorize())
                .await
                .map_err(|_| KEY_ERROR)?
                .map_err(|_| KEY_ERROR)?,
        );
    }
    let (proxy, session) = guard.as_ref().unwrap();
    let mut sent = 0;
    for &code in &codes {
        if proxy
            .notify_keyboard_keysym(session, code, KeyState::Pressed, Default::default())
            .await
            .is_err()
        {
            break;
        }
        sent += 1;
    }
    let mut ok = sent == codes.len();
    for &code in codes[..sent].iter().rev() {
        ok &= proxy
            .notify_keyboard_keysym(session, code, KeyState::Released, Default::default())
            .await
            .is_ok()
    }
    if !ok {
        *guard = None;
        return Err(KEY_ERROR);
    }
    Ok(())
}

fn entry(s: &str) -> Option<String> {
    let mut fields = BTreeMap::new();
    let mut section = false;
    for line in s.lines() {
        if line.starts_with('[') {
            section = line == "[Desktop Entry]"
        } else if section && let Some((k, v)) = line.split_once('=') {
            fields.insert(k, v);
        }
    }
    if fields.get("Type") != Some(&"Application")
        || ["NoDisplay", "Hidden", "Terminal"]
            .iter()
            .any(|k| fields.get(k) == Some(&"true"))
        || !fields.contains_key("Exec")
    {
        return None;
    }
    fields
        .get("Name")
        .filter(|v| !v.trim().is_empty())
        .map(|s| s.to_string())
}
pub(super) async fn apps() -> Result<BTreeMap<String, String>> {
    tokio::task::spawn_blocking(|| {
        let mut roots = vec![
            env::var_os("XDG_DATA_HOME")
                .map(PathBuf::from)
                .unwrap_or_else(|| env::home_dir().unwrap_or_default().join(".local/share")),
        ];
        roots.extend(env::split_paths(
            &env::var_os("XDG_DATA_DIRS").unwrap_or_else(|| "/usr/local/share:/usr/share".into()),
        ));
        let mut results = BTreeMap::new();
        let mut seen = std::collections::HashSet::new();
        for root in roots.into_iter().filter(|r| r.is_absolute()) {
            let Ok(files) = fs::read_dir(root.join("applications")) else {
                continue;
            };
            for file in files.flatten() {
                let Ok(id) = file.file_name().into_string() else {
                    continue;
                };
                if !id.ends_with(".desktop") || id.starts_with('-') || !seen.insert(id.clone()) {
                    continue;
                }
                if let Ok(s) = fs::read_to_string(file.path())
                    && let Some(name) = entry(&s)
                {
                    results.insert(id, name);
                }
            }
        }
        results
    })
    .await
    .map_err(|_| ABSENT)
}
pub(super) async fn launch(id: &str) -> Result<()> {
    let status = tokio::time::timeout(
        std::time::Duration::from_secs(6),
        tokio::process::Command::new("gtk-launch")
            .arg(id)
            .kill_on_drop(true)
            .status(),
    )
    .await
    .map_err(|_| ABSENT)?
    .map_err(|_| "Se necesita gtk-launch.")?;
    if status.success() {
        Ok(())
    } else {
        Err(ABSENT)
    }
}
fn stream(row: &Value) -> Option<(String, Session)> {
    let props = &row["properties"];
    let name = props["application.name"]
        .as_str()
        .or_else(|| props["application.process.binary"].as_str())?;
    let id = props["application.process.binary"].as_str().unwrap_or(name);
    let volume = row["volume"]
        .as_object()?
        .values()
        .filter_map(|v| v["value"].as_u64())
        .max()?;
    Some((
        row["index"].as_u64()?.to_string(),
        Session {
            id: id.to_owned(),
            name: name.to_owned(),
            level: ((volume.min(65536) * 100 + 32768) / 65536) as u8,
            muted: row["mute"].as_bool()?,
        },
    ))
}
pub(super) async fn mix(cmd: &Command) -> Result<Vec<Session>> {
    let output = command(
        "pactl",
        &["--format=json", "list", "sink-inputs"],
        MIX_ERROR,
    )
    .await?;
    let rows: Vec<Value> = serde_json::from_str(&output).map_err(|_| MIX_ERROR)?;
    let mut result = BTreeMap::new();
    let mut change = None;
    for (index, mut session) in rows.iter().filter_map(stream) {
        if cmd.target() == Some(&session.id) {
            let (level, muted) = *change.get_or_insert(cmd.update(&session)?);
            if matches!(cmd, Command::Toggle(_)) {
                command(
                    "pactl",
                    &["set-sink-input-mute", &index, if muted { "1" } else { "0" }],
                    MIX_ERROR,
                )
                .await?;
                session.muted = muted;
            } else {
                command(
                    "pactl",
                    &["set-sink-input-volume", &index, &format!("{level}%")],
                    MIX_ERROR,
                )
                .await?;
                session.level = level;
            }
        }
        result.entry(session.id.clone()).or_insert(session);
    }
    if cmd.target().is_some() && change.is_none() {
        return Err(ABSENT);
    }
    Ok(result.into_values().collect())
}
#[test]
fn desktop_and_audio_metadata() {
    let sample = "[Desktop Entry]\nName=Editor\nType=Application\nExec=editor\n[Desktop Action new]\nName=Ignored";
    assert_eq!(entry(sample).as_deref(), Some("Editor"));
    assert_eq!(entry(&sample.replace("Exec=", "Hidden=true\nExec=")), None);
    let (_,s)=stream(&json!({"index":7,"mute":false,"properties":{"application.name":"Music","application.process.binary":"player"},"volume":{"left":{"value":32768}}})).unwrap();
    assert_eq!((s.id.as_str(), s.level), ("player", 50));
}
