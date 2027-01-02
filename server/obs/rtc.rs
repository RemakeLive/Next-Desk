// Optional Linux sender. Only a fixed executable beside the trusted host can
// be selected, and the helper never receives OBS or pairing credentials.
use std::{os::unix::fs::PermissionsExt, process::Stdio, time::Duration};
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    process::{Child, ChildStdin, ChildStdout, Command},
    sync::OnceCell,
    time::timeout,
};

static PROBE: OnceCell<bool> = OnceCell::const_new();
const LIMIT: usize = 32 * 1024;

fn command() -> Option<Command> {
    if std::env::var("NEXT_DESK_OBS_RTC").as_deref() != Ok("1") {
        return None;
    }
    let helper = std::env::current_exe()
        .ok()?
        .with_file_name("next-desk-rtc");
    let metadata = helper.symlink_metadata().ok()?;
    if !metadata.is_file() || metadata.permissions().mode() & 0o022 != 0 {
        return None;
    }
    let mut cmd = Command::new(helper);
    cmd.env_clear().kill_on_drop(true).stderr(Stdio::null());
    for key in ["GST_PLUGIN_PATH", "GST_REGISTRY", "XDG_CACHE_HOME"] {
        if let Some(val) = std::env::var_os(key) {
            cmd.env(key, val);
        }
    }
    Some(cmd)
}
pub(crate) fn enabled() -> bool {
    PROBE.get() == Some(&true) && command().is_some()
}
pub(crate) async fn available() -> bool {
    let Some(mut cmd) = command() else {
        return false;
    };
    *PROBE
        .get_or_init(|| async move {
            let check = cmd
                .arg("--check")
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .status();
            matches!(timeout(Duration::from_secs(3),check).await,Ok(Ok(s))if s.success())
        })
        .await
}

// Only receive-only, non-trickled audio/video offers are supported. No remote
// candidate or alternate destination can be supplied by the browser.
fn valid_offer(s: &str) -> bool {
    let value = s.to_ascii_lowercase();
    value.starts_with("v=0\r\n")
        && value.len() <= LIMIT
        && ![
            "candidate",
            "ice-lite",
            "\0",
            "a=sendrecv",
            "a=sendonly",
            "m=application",
            "a=remote-",
        ]
        .iter()
        .any(|p| value.contains(p))
        && value.lines().filter(|l| l.starts_with("m=")).count() == 2
        && value.lines().filter(|l| *l == "a=recvonly").count() == 2
        && value
            .lines()
            .all(|l| !l.starts_with("c=") || l == "c=in ip4 0.0.0.0")
}
fn local_answer(s: &str) -> bool {
    let mut candidate = false;
    for line in s.lines() {
        if line.starts_with("a=candidate:") {
            let parts: Vec<_> = line.split_ascii_whitespace().collect();
            if parts.len() != 8
                || parts[1] != "1"
                || !parts[2].eq_ignore_ascii_case("udp")
                || parts[4] != "127.0.0.1"
                || parts[5].parse::<u16>().ok().is_none_or(|v| v == 0)
                || parts[6..] != ["typ", "host"]
            {
                return false;
            }
            candidate = true;
        }
    }
    candidate
}
pub(crate) struct Sender {
    _child: Child,
    input: ChildStdin,
    output: ChildStdout,
}
impl Sender {
    pub(crate) async fn start(mode: u8, offer: &str) -> Option<(Self, String)> {
        if !enabled() || !valid_offer(offer) {
            return None;
        }
        let mut cmd = command()?;
        if std::env::var("NEXT_DESK_OBS_RTC_MARKER").as_deref() == Ok("1") {
            cmd.env("ND_MEASURE_PTS", "1");
        }
        let mut child = cmd
            .arg(mode.to_string())
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .spawn()
            .ok()?;
        let mut input = child.stdin.take()?;
        let mut output = child.stdout.take()?;
        input.write_u32_le(offer.len() as u32).await.ok()?;
        input.write_all(offer.as_bytes()).await.ok()?;
        let n = output.read_u32_le().await.ok()? as usize;
        if n > LIMIT {
            return None;
        }
        let mut answer = vec![0; n];
        output.read_exact(&mut answer).await.ok()?;
        let s = String::from_utf8(answer).ok()?;
        if !local_answer(&s) {
            return None;
        }
        Some((
            Self {
                _child: child,
                input,
                output,
            },
            s,
        ))
    }
    pub(crate) async fn ready(&mut self) -> Option<()> {
        (self.output.read_u8().await.ok()? == 1).then_some(())
    }
    pub(crate) async fn push(&mut self, data: &[u8]) -> Option<()> {
        self.input.write_all(data).await.ok()?;
        self.ready().await
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rtc_requires_receive_only_offer_and_loopback_udp_answer() {
        let offer = "v=0\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\na=recvonly\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\na=recvonly\r\n";
        assert!(valid_offer(offer));
        for bad in [
            "a=candidate:1",
            "a=CaNdIdAtE:1",
            "a=ice-lite",
            "m=application",
            "c=IN IP4 192.0.2.1",
            "a=sendrecv",
        ] {
            assert!(!valid_offer(&format!("{offer}{bad}\r\n")));
        }
        let local = "a=candidate:1 1 UDP 2015364351 127.0.0.1 50231 typ host";
        assert!(local_answer(local));
        for invalid in [
            local.replace("UDP", "TCP"),
            local.replace("host", "relay"),
            local.replace("127.0.0.1", "192.0.2.1"),
            local.replace("50231", "0"),
        ] {
            assert!(!local_answer(&format!("{local}\r\n{invalid}")));
        }
        assert!(!local_answer(offer));
    }
}
