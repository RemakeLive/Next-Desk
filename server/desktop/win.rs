use super::*;
use crate::controls::command;
use windows::{
    Win32::{
        Foundation::CloseHandle,
        Media::Audio::*,
        System::{Com::*, Threading::*},
        UI::Input::KeyboardAndMouse::*,
    },
    core::{Interface, PWSTR},
};

pub(super) async fn apps() -> Result<BTreeMap<String, String>> {
    let output=command("powershell.exe",&["-NoProfile","-NonInteractive","-Command","[Console]::OutputEncoding=[Text.Encoding]::UTF8; ConvertTo-Json -InputObject @(Get-StartApps | Select-Object Name,AppID) -Compress"],ABSENT).await?;
    let rows: Vec<Value> =
        serde_json::from_str(output.trim_start_matches('\u{feff}')).map_err(|_| ABSENT)?;
    Ok(rows
        .iter()
        .filter_map(|r| {
            Some((
                r["AppID"].as_str()?.to_owned(),
                r["Name"].as_str()?.to_owned(),
            ))
        })
        .collect())
}
pub(super) async fn launch(id: &str) -> Result<()> {
    let mut child = tokio::process::Command::new("explorer.exe")
        .arg(format!("shell:AppsFolder\\{id}"))
        .spawn()
        .map_err(|_| ABSENT)?;
    tokio::spawn(async move {
        let _ = child.wait().await;
    });
    Ok(())
}
pub(super) async fn send(chord: &[String]) -> Result<()> {
    let key = |k: &String, flags| INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT {
                wVk: VIRTUAL_KEY(keys::code(k).unwrap().1),
                dwFlags: if matches!(
                    k.as_str(),
                    "left"
                        | "right"
                        | "up"
                        | "down"
                        | "home"
                        | "end"
                        | "pageup"
                        | "pagedown"
                        | "delete"
                        | "meta"
                ) {
                    flags | KEYEVENTF_EXTENDEDKEY
                } else {
                    flags
                },
                ..Default::default()
            },
        },
    };
    let events = chord
        .iter()
        .map(|k| key(k, Default::default()))
        .chain(chord.iter().rev().map(|k| key(k, KEYEVENTF_KEYUP)))
        .collect::<Vec<_>>();
    // SAFETY: each record is initialized keyboard input and lives through SendInput.
    let count = unsafe { SendInput(&events, size_of::<INPUT>() as i32) } as usize;
    if count == events.len() {
        return Ok(());
    }
    if count > 0 {
        // SAFETY: release only keys that were pressed but not released.
        unsafe {
            SendInput(
                &events[count.max(events.len() - count)..],
                size_of::<INPUT>() as i32,
            )
        };
    }
    Err(KEY_ERROR)
}
fn process_name(pid: u32) -> Option<String> {
    let mut buf = vec![0u16; 32768];
    let mut len = buf.len() as u32;
    // SAFETY: storage and length agree, and the owned handle is closed on both paths.
    unsafe {
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
        let status = QueryFullProcessImageNameW(
            handle,
            PROCESS_NAME_FORMAT(0),
            PWSTR(buf.as_mut_ptr()),
            &mut len,
        );
        let _ = CloseHandle(handle);
        status.ok()?;
    }
    Some(
        String::from_utf16_lossy(&buf[..len as usize])
            .rsplit('\\')
            .next()?
            .to_owned(),
    )
}
fn audio(cmd: Command) -> Result<Vec<Session>> {
    // SAFETY: COM pointers never leave this thread and are dropped before CoUninitialize.
    unsafe {
        CoInitializeEx(None, COINIT_MULTITHREADED)
            .ok()
            .map_err(|_| MIX_ERROR)?;
        let result = (|| -> windows::core::Result<_> {
            let devices: IMMDeviceEnumerator =
                CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
            let endpoint = devices.GetDefaultAudioEndpoint(eRender, eMultimedia)?;
            let manager: IAudioSessionManager2 = endpoint.Activate(CLSCTX_ALL, None)?;
            let list = manager.GetSessionEnumerator()?;
            let mut result = BTreeMap::new();
            let mut change = None;
            for i in 0..list.GetCount()? {
                let session = list.GetSession(i)?;
                let pid = session.cast::<IAudioSessionControl2>()?.GetProcessId()?;
                let Some(id) = process_name(pid) else {
                    continue;
                };
                let volume = session.cast::<ISimpleAudioVolume>()?;
                let mut item = Session {
                    name: id.trim_end_matches(".exe").to_owned(),
                    id,
                    level: (volume.GetMasterVolume()? * 100.).round() as u8,
                    muted: volume.GetMute()?.as_bool(),
                };
                if cmd.target() == Some(&item.id) {
                    let (level, mute) = *change.get_or_insert_with(|| cmd.update(&item).unwrap());
                    if matches!(cmd, Command::Toggle(_)) {
                        volume.SetMute(mute, std::ptr::null())?;
                        item.muted = mute;
                    } else {
                        volume.SetMasterVolume(level as f32 / 100., std::ptr::null())?;
                        item.level = level;
                    }
                }
                result.entry(item.id.clone()).or_insert(item);
            }
            Ok((change, result))
        })();
        CoUninitialize();
        let (change, rows) = result.map_err(|_| MIX_ERROR)?;
        if cmd.target().is_some() && change.is_none() {
            return Err(ABSENT);
        }
        Ok(rows.into_values().collect())
    }
}
pub(super) async fn mix(cmd: &Command) -> Result<Vec<Session>> {
    let cmd = cmd.clone();
    tokio::task::spawn_blocking(|| audio(cmd))
        .await
        .map_err(|_| MIX_ERROR)?
}
