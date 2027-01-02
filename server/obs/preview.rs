// Optional program tap. A private Linux socket is the only media input.
// Frames never travel through the OBS WebSocket session or its event cache.
use super::*;
use std::{
    os::unix::fs::{FileTypeExt, MetadataExt},
    path::PathBuf,
};
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::UnixStream,
};

const WIDTH: u32 = 480;
const HEIGHT: u32 = 270;
const IDLE: Duration = Duration::from_millis(800);
const FRAME: Duration = Duration::from_millis(100);

#[derive(Default)]
pub(super) struct Preview {
    dir: Option<PathBuf>,
    av_dir: Option<PathBuf>,
    av_slot: Arc<tokio::sync::Mutex<()>>,
    session: tokio::sync::Mutex<Option<Session>>,
    // Stop must be able to invalidate an image while its pixels are being read.
    live: Mutex<Option<String>>,
}

struct Session {
    id: String,
    epoch: u64,
    last: Option<Instant>,
    opened: Instant,
    stream: UnixStream,
}

impl Preview {
    pub(super) fn from_env() -> Self {
        Self {
            av_dir: std::env::var_os("NEXT_DESK_OBS_AV_DIR").map(PathBuf::from),
            dir: std::env::var_os("NEXT_DESK_OBS_PREVIEW_DIR").map(PathBuf::from),
            ..Self::default()
        }
    }

    fn endpoint(&self) -> Option<(PathBuf, u32)> {
        Self::socket(self.dir.as_ref()?, "program.sock")
    }

    fn socket(dir: &std::path::Path, name: &str) -> Option<(PathBuf, u32)> {
        let uid = std::fs::metadata("/proc/self").ok()?.uid();
        let root = dir.symlink_metadata().ok()?;
        if !dir.is_absolute() || !root.is_dir() || root.uid() != uid || root.mode() & 0o077 != 0 {
            return None;
        }
        let path = dir.join(name);
        let socket = path.symlink_metadata().ok()?;
        (socket.file_type().is_socket() && socket.uid() == uid && socket.mode() & 0o077 == 0)
            .then_some((path, uid))
    }
}

impl Client {
    fn preview_ready(&self, epoch: u64) -> bool {
        let state = self.state.lock().unwrap();
        self.active()
            && state.connected
            && !state.transitioning
            && !state.requests.is_empty()
            && state.collection_epoch == epoch
    }

    pub(super) fn can_preview(&self, access: &Access) -> bool {
        matches!(access, Access::Owner) && self.preview.endpoint().is_some()
    }

    pub(super) async fn preview(&self, access: &Access, command: Command) -> Result<Value, Error> {
        if !matches!(access, Access::Owner) {
            return Err(Error::Restricted);
        }
        if let Command::PreviewStop { session } = command {
            let mut live = self.preview.live.lock().unwrap();
            if live.as_deref() == Some(&session) {
                *live = None;
                if let Ok(mut slot) = self.preview.session.try_lock() {
                    *slot = None;
                }
            }
            return Ok(Value::Null);
        }
        let mut slot = self.preview.session.try_lock().map_err(|_| Error::Busy)?;
        if let Some(current) = slot.as_ref()
            && (current.last.unwrap_or(current.opened).elapsed() > IDLE
                || !self.preview_ready(current.epoch)
                || self.preview.live.lock().unwrap().as_ref() != Some(&current.id))
        {
            *slot = None;
        }
        match command {
            Command::PreviewStart {
                collection_epoch: epoch,
            } => {
                if !self.preview_ready(epoch) {
                    return Err(Error::StaleCollection);
                }
                if slot.is_some() {
                    return Err(Error::Busy);
                }
                let (path, uid) = self.preview.endpoint().ok_or(Error::Unavailable)?;
                let stream = tokio::time::timeout(IDLE, UnixStream::connect(path))
                    .await
                    .map_err(|_| Error::Offline)?
                    .map_err(|_| Error::Offline)?;
                if stream.peer_cred().map_err(|_| Error::Offline)?.uid() != uid
                    || !self.preview_ready(epoch)
                {
                    return Err(Error::Restricted);
                }
                let id = format!("{:032x}", rand::random::<u128>());
                let result = json!({"session":id});
                *self.preview.live.lock().unwrap() = Some(id.clone());
                *slot = Some(Session {
                    id,
                    epoch,
                    last: None,
                    opened: Instant::now(),
                    stream,
                });
                Ok(result)
            }
            Command::PreviewFrame { session } => {
                if slot.as_ref().is_none_or(|s| s.id != session) {
                    return Err(Error::Restricted);
                }
                // Taking the stream out of the slot also fails closed if a read
                // future is cancelled mid-frame. Never resume a partial payload.
                let mut current = slot.take().ok_or(Error::Restricted)?;
                if let Some(last) = current.last {
                    tokio::time::sleep(FRAME.saturating_sub(last.elapsed())).await;
                }
                if !self.preview_ready(current.epoch)
                    || self.preview.endpoint().is_none()
                    || self.preview.live.lock().unwrap().as_ref() != Some(&session)
                {
                    return Err(Error::Restricted);
                }
                current.last = Some(Instant::now());
                let mut pixels = vec![0; (WIDTH * HEIGHT * 4) as usize];
                let sequence = tokio::time::timeout(Duration::from_millis(1200), async {
                    current.stream.write_u8(1).await?;
                    let seq = current.stream.read_u64_le().await?;
                    current.stream.read_exact(&mut pixels).await?;
                    Ok::<_, std::io::Error>(seq)
                })
                .await
                .map_err(|_| Error::Offline)?
                .map_err(|_| Error::Offline)?;
                let image = tokio::task::spawn_blocking(move || encode(&pixels))
                    .await
                    .map_err(|_| Error::Protocol)??;
                if !self.preview_ready(current.epoch)
                    || self.preview.endpoint().is_none()
                    || self.preview.live.lock().unwrap().as_ref() != Some(&session)
                {
                    return Err(Error::Restricted);
                }
                *slot = Some(current);
                Ok(json!({"image":image,"sequence":sequence}))
            }
            _ => Err(Error::Restricted),
        }
    }
}

fn encode(pixels: &[u8]) -> Result<String, Error> {
    let mut out = Vec::new();
    let mut encoder = png::Encoder::new(&mut out, WIDTH, HEIGHT);
    encoder.set_color(png::ColorType::Rgba);
    encoder.set_compression(png::Compression::Fast);
    encoder
        .write_header()
        .map_err(|_| Error::Protocol)?
        .write_image_data(pixels)
        .map_err(|_| Error::Protocol)?;
    if out.len() > 600_000 {
        return Err(Error::Protocol);
    }
    Ok(format!("data:image/png;base64,{}", STANDARD.encode(out)))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::os::unix::fs::PermissionsExt;
    use tokio::net::UnixListener;

    fn fixture() -> (Client, tempfile::TempDir, UnixListener) {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("program.sock");
        let listener = UnixListener::bind(&path).unwrap();
        std::fs::set_permissions(folder.path(), std::fs::Permissions::from_mode(0o700)).unwrap();
        std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o600)).unwrap();
        let mut client = Client::new(None, None);
        client.preview.dir = Some(folder.path().to_owned());
        {
            let mut state = client.state.lock().unwrap();
            state.connected = true;
            state.requests.insert("GetVersion".to_owned());
        }
        (client, folder, listener)
    }
    fn start() -> Command {
        Command::PreviewStart {
            collection_epoch: 0,
        }
    }
    fn frame(session: &str) -> Command {
        Command::PreviewFrame {
            session: session.to_string(),
        }
    }
    fn stop(session: &str) -> Command {
        Command::PreviewStop {
            session: session.to_string(),
        }
    }
    async fn connect(client: &Client, listener: &UnixListener) -> (String, UnixStream) {
        let session = client.command(Access::Owner, start()).await.unwrap()["session"]
            .as_str()
            .unwrap()
            .to_owned();
        let (socket, _) = listener.accept().await.unwrap();
        (session, socket)
    }
    #[tokio::test]
    async fn local_only_private_and_lease_bound() {
        let (client, dir, listener) = fixture();
        let (_tx, revoked) = watch::channel(false);
        let phone = Access::Paired {
            scopes: vec!["read".into(), "owner".into()].into(),
            expires: Instant::now() + DEADLINE,
            revoked,
        };
        assert!(!client.can_preview(&phone));
        assert!(matches!(
            client.command(phone.clone(), start()).await,
            Err(Error::Restricted)
        ));
        std::fs::set_permissions(dir.path(), std::fs::Permissions::from_mode(0o755)).unwrap();
        assert!(!client.can_preview(&Access::Owner));
        assert!(matches!(
            client.command(Access::Owner, start()).await,
            Err(Error::Unavailable)
        ));
        std::fs::set_permissions(dir.path(), std::fs::Permissions::from_mode(0o700)).unwrap();
        assert!(client.can_preview(&Access::Owner));
        let (session, mut peer) = connect(&client, &listener).await;
        assert!(matches!(
            client.command(Access::Owner, start()).await,
            Err(Error::Busy)
        ));
        for command in [frame(&session), stop(&session)] {
            assert!(matches!(
                client.command(phone.clone(), command).await,
                Err(Error::Restricted)
            ));
        }
        assert!(matches!(
            client.command(Access::Owner, frame("wrong")).await,
            Err(Error::Restricted)
        ));
        let (_, reply) = tokio::join!(
            async {
                assert_eq!(peer.read_u8().await.unwrap(), 1);
                peer.write_u64_le(41).await.unwrap();
                peer.write_all(&vec![42; (WIDTH * HEIGHT * 4) as usize])
                    .await
                    .unwrap();
            },
            client.command(Access::Owner, frame(&session))
        );
        let reply = reply.unwrap();
        assert_eq!(reply["sequence"], 41);
        assert!(
            reply["image"]
                .as_str()
                .unwrap()
                .starts_with("data:image/png;base64,iVBOR")
        );
        client.command(Access::Owner, stop(&session)).await.unwrap();
        assert!(matches!(
            client.command(Access::Owner, frame(&session)).await,
            Err(Error::Restricted)
        ));
        assert!(peer.read_u8().await.is_err());
    }

    #[tokio::test]
    async fn withheld_on_in_flight_stop_disconnect_collection_change_and_disable() {
        for reason in 0..4 {
            let (client, _dir, listener) = fixture();
            let (session, mut peer) = connect(&client, &listener).await;
            let (_, result) = tokio::join!(
                async {
                    assert_eq!(peer.read_u8().await.unwrap(), 1);
                    assert!(matches!(
                        client.command(Access::Owner, frame(&session)).await,
                        Err(Error::Busy)
                    ));
                    match reason {
                        0 => {
                            client.command(Access::Owner, stop(&session)).await.unwrap();
                        }
                        1 => client.state.lock().unwrap().clear(),
                        2 => client
                            .state
                            .lock()
                            .unwrap()
                            .record(json!({"eventType":"CurrentSceneCollectionChanging"})),
                        _ => client.disable(),
                    }
                    peer.write_u64_le(42).await.unwrap();
                    peer.write_all(&vec![123; (WIDTH * HEIGHT * 4) as usize])
                        .await
                        .unwrap();
                },
                client.command(Access::Owner, frame(&session))
            );
            assert!(matches!(result, Err(Error::Restricted)));
            assert!(
                client
                    .command(Access::Owner, frame(&session))
                    .await
                    .is_err()
            );
        }
    }

    #[tokio::test]
    async fn a_partial_frame_cannot_be_resumed() {
        let (client, _dir, listener) = fixture();
        let (session, mut peer) = connect(&client, &listener).await;
        let (_, result) = tokio::join!(
            async {
                peer.read_u8().await.unwrap();
                peer.write_u64_le(22).await.unwrap();
                peer.write_all(&[33, 44]).await.unwrap();
                peer.shutdown().await.unwrap();
            },
            client.command(Access::Owner, frame(&session))
        );
        assert!(matches!(result, Err(Error::Offline)));
        assert!(
            client
                .command(Access::Owner, frame(&session))
                .await
                .is_err()
        );
    }
}

// The opt-in A/V module has a separate socket, consent flag and exclusive lease.
pub(crate) struct AvLease {
    pub mode: u8,
    guard: tokio::sync::OwnedMutexGuard<()>,
}
pub(crate) struct AvStream {
    mode: u8,
    socket: UnixStream,
    _guard: tokio::sync::OwnedMutexGuard<()>,
}
impl Client {
    pub(crate) fn av_enabled(&self) -> bool {
        self.preview
            .av_dir
            .as_ref()
            .and_then(|d| Preview::socket(d, "av.sock"))
            .is_some()
    }
    pub(crate) fn av_ready(&self, epoch: u64) -> bool {
        self.preview_ready(epoch) && self.av_enabled()
    }
    pub(crate) fn reserve_av(&self) -> Option<AvLease> {
        let guard = self.preview.av_slot.clone().try_lock_owned().ok()?;
        let mode = match std::env::var("NEXT_DESK_OBS_AV_MODE").as_deref() {
            Ok("180p15") => 4,
            Ok("360p30") => 5,
            Ok("360p15") => 6,
            Ok("180p30") | Err(std::env::VarError::NotPresent) => 3,
            _ => return None,
        };
        Some(AvLease { mode, guard })
    }
    pub(crate) async fn open_av(&self, epoch: u64, lease: AvLease) -> Option<AvStream> {
        let AvLease { mode, guard } = lease;
        let (path, uid) = Preview::socket(self.preview.av_dir.as_ref()?, "av.sock")?;
        let socket = tokio::time::timeout(IDLE, UnixStream::connect(path))
            .await
            .ok()?
            .ok()?;
        if socket.peer_cred().ok()?.uid() != uid || !self.av_ready(epoch) {
            return None;
        }
        Some(AvStream {
            mode,
            socket,
            _guard: guard,
        })
    }
}
impl AvStream {
    pub(crate) async fn packet(&mut self) -> Option<Vec<u8>> {
        let pixels = if self.mode >= 5 { 640 * 360 } else { 320 * 180 };
        tokio::time::timeout(Duration::from_millis(1200), async {
            self.socket.write_u8(self.mode).await.ok()?;
            let mut header = [0; 32];
            self.socket.read_exact(&mut header).await.ok()?;
            let count = u64::from_le_bytes(header[16..24].try_into().ok()?);
            if count > 16 {
                return None;
            }
            let mut packet = header.to_vec();
            packet.resize(32 + 4112 * count as usize + pixels * 4, 0);
            self.socket.read_exact(&mut packet[32..]).await.ok()?;
            Some(packet)
        })
        .await
        .ok()?
    }
    pub(crate) async fn frame(&mut self) -> Option<Vec<u8>> {
        use std::io::Write;
        let mut packet = self.packet().await?;
        let mode = self.mode;
        tokio::task::spawn_blocking(move || {
            // Delta rows before DEFLATE. Each packet is independently decodable,
            // even when a slow reader has skipped one or more native frames.
            let stride = if mode >= 5 { 640 * 4 } else { 320 * 4 };
            let start = packet.len() - stride * (if mode >= 5 { 360 } else { 180 });
            for pos in ((start + stride)..packet.len()).rev() {
                packet[pos] = packet[pos].wrapping_sub(packet[pos - stride]);
            }
            let mut encoder =
                flate2::write::DeflateEncoder::new(vec![mode], flate2::Compression::fast());
            encoder.write_all(&packet).ok()?;
            encoder.finish().ok()
        })
        .await
        .ok()?
    }
}

#[cfg(test)]
#[tokio::test]
async fn av_consumes_one_credit_and_rejects_oversize_or_truncated_frames() {
    use std::io::Read;
    for (count, size) in [(u64::MAX, 0), (1, 10), (0, 320 * 180 * 4)] {
        let (socket, mut peer) = UnixStream::pair().unwrap();
        let mut av = AvStream {
            mode: 3,
            socket,
            _guard: Arc::new(tokio::sync::Mutex::new(())).lock_owned().await,
        };
        let (_, result) = tokio::join!(
            async {
                assert_eq!(peer.read_u8().await.unwrap(), 3);
                let mut data = vec![0; 32 + size];
                data[16..24].copy_from_slice(&count.to_le_bytes());
                peer.write_all(&data).await.unwrap();
                peer.shutdown().await.unwrap();
            },
            av.frame()
        );
        if count == 0 {
            let compressed = result.unwrap();
            let mut raw = Vec::new();
            assert_eq!(compressed[0], 3);
            flate2::read::DeflateDecoder::new(&compressed[1..])
                .read_to_end(&mut raw)
                .unwrap();
            assert_eq!(raw.len(), 32 + size);
        } else {
            assert!(result.is_none())
        }
    }
}
