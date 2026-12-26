// Native adapter operations, independent from action IDs in the installed catalog.
#[derive(Copy, Clone, Debug, PartialEq, Eq, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Action {
    Mic,
    Mute,
    Up,
    Down,
    Previous,
    Play,
    Next,
}
#[cfg(target_os = "linux")]
mod linux;
#[cfg(target_os = "macos")]
mod macos;
#[cfg(windows)]
mod windows;

#[derive(Default)]
pub struct Device {
    #[cfg(target_os = "macos")]
    previous_input: Option<u8>,
    #[cfg(test)]
    pub simulated: Option<Vec<Action>>,
}
impl Device {
    pub async fn execute(&mut self, action: Action) -> Result<(), &'static str> {
        #[cfg(test)]
        if let Some(events) = self.simulated.as_mut() {
            events.push(action);
            return Ok(());
        }
        self.platform(action).await
    }
}

pub(crate) async fn command(
    binary: &str,
    args: &[&str],
    error: &'static str,
) -> Result<String, &'static str> {
    let mut child = tokio::process::Command::new(binary);
    #[cfg(windows)]
    child.creation_flags(0x08000000);
    let output = tokio::time::timeout(
        std::time::Duration::from_secs(4),
        child.args(args).kill_on_drop(true).output(),
    )
    .await
    .map_err(|_| "El control del sistema tardó demasiado.")?
    .map_err(|_| error)?;
    if !output.status.success() {
        return Err(error);
    }
    Ok(String::from_utf8_lossy(&output.stdout).trim().to_owned())
}
