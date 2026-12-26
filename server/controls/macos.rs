use super::{Action, Device, command};

async fn script(source: &str) -> Result<String, &'static str> {
    command(
        "/usr/bin/osascript",
        &["-e", source],
        "Revisa el dispositivo de audio y los permisos de Automatización en macOS.",
    )
    .await
}
async fn volume(query: &str) -> Result<u8, &'static str> {
    script(query)
        .await?
        .parse()
        .map_err(|_| "El dispositivo no admite ajuste de volumen.")
}
impl Device {
    pub(super) async fn platform(&mut self, action: Action) -> Result<(), &'static str> {
        match action {
            Action::Mute => {
                script("if output muted of (get volume settings) then\nset volume without output muted\nelse\nset volume with output muted\nend if").await?;
            }
            Action::Up | Action::Down => {
                let current = volume("output volume of (get volume settings)").await?;
                let next = if action == Action::Up {
                    current.saturating_add(5).min(100)
                } else {
                    current.saturating_sub(5)
                };
                script(&format!("set volume output volume {next}")).await?;
            }
            Action::Mic => {
                let current = volume("input volume of (get volume settings)").await?;
                // Never activate an input that was already at zero before we took control.
                let next = if current == 0 {
                    self.previous_input
                        .ok_or("Ajusta el nivel de entrada en macOS antes de usar el micrófono.")?
                } else {
                    0
                };
                script(&format!("set volume input volume {next}")).await?;
                self.previous_input = (current != 0).then_some(current);
            }
            other => {
                let method = match other {
                    Action::Previous => "previous track",
                    Action::Next => "next track",
                    Action::Play => "playpause",
                    _ => return Err("Acción desconocida."),
                };
                // Compile the dictionary only for an installed, running player.
                for name in ["Spotify", "Music"] {
                    if script(&format!("application \"{name}\" is running"))
                        .await
                        .as_deref()
                        == Ok("true")
                    {
                        script(&format!("tell application \"{name}\" to {method}")).await?;
                        return Ok(());
                    }
                }
                return Err("Abre Música o Spotify en el Mac.");
            }
        }
        Ok(())
    }
}
