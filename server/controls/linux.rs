use super::{Action, Device, command};

async fn pactl(args: &[&str]) -> Result<String, &'static str> {
    command("pactl", args, "Revisa pactl y el servicio de sonido.").await
}
async fn call(dest: &str, path: &str, method: &str) -> Result<String, &'static str> {
    command(
        "gdbus",
        &[
            "call",
            "--session",
            "--dest",
            dest,
            "--object-path",
            path,
            "--method",
            method,
        ],
        "Comprueba gdbus y la sesión de escritorio.",
    )
    .await
}
fn step(output: &str) -> Result<u32, &'static str> {
    output
        .split('%')
        .take(output.matches('%').count())
        .filter_map(|s| s.split_whitespace().next_back()?.parse::<u32>().ok())
        .max()
        .map(|v| 100_u32.saturating_sub(v).min(5))
        .ok_or("Volumen desconocido.")
}
impl Device {
    pub(super) async fn platform(&mut self, action: Action) -> Result<(), &'static str> {
        match action {
            Action::Mic => pactl(&["set-source-mute", "@DEFAULT_SOURCE@", "toggle"]).await?,
            Action::Mute => pactl(&["set-sink-mute", "@DEFAULT_SINK@", "toggle"]).await?,
            Action::Down => pactl(&["set-sink-volume", "@DEFAULT_SINK@", "-5%"]).await?,
            Action::Up => {
                let delta = step(&pactl(&["get-sink-volume", "@DEFAULT_SINK@"]).await?)?;
                if delta == 0 {
                    return Ok(());
                }
                pactl(&["set-sink-volume", "@DEFAULT_SINK@", &format!("+{delta}%")]).await?
            }
            other => {
                let method = match other {
                    Action::Previous => "Previous",
                    Action::Next => "Next",
                    Action::Play => "PlayPause",
                    _ => return Err("Acción desconocida."),
                };
                let names = call(
                    "org.freedesktop.DBus",
                    "/org/freedesktop/DBus",
                    "org.freedesktop.DBus.ListNames",
                )
                .await?;
                let player = names
                    .split('\'')
                    .find(|n| n.starts_with("org.mpris.MediaPlayer2."))
                    .ok_or("Abre un reproductor compatible con MPRIS.")?;
                call(
                    player,
                    "/org/mpris/MediaPlayer2",
                    &format!("org.mpris.MediaPlayer2.Player.{method}"),
                )
                .await?
            }
        };
        Ok(())
    }
}

#[test]
fn volume_limit() {
    assert_eq!(step("left: 46% / right: 56%"), Ok(5));
    assert_eq!(step("left: 98 % / right: 90 %"), Ok(2));
    assert_eq!(step("mono: 120%"), Ok(0));
    assert!(step("unavailable").is_err());
}
