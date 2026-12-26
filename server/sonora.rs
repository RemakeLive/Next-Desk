// Adapted from RemakeLive/plugins-example-tiktools, plugins/sonora (MIT).
// Only the protocol adapter touches the playback socket. Never accept raw requests.
use serde_json::{Value, json};
use std::{path::PathBuf, time::Duration};
use tokio::io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader};

const INVALID: &str = "Parámetros de Sonora inválidos.";
const OFFLINE: &str = "Sonora no está disponible.";
const LIMIT: u64 = 1024 * 1024;
pub fn request(id: &str, args: &Value) -> Result<Value, &'static str> {
    match id {
        "sonora.play" | "sonora.pause" | "sonora.previous" | "sonora.next" => {
            Ok(json!({"playback":&id[7..]}))
        }
        "sonora.queue" => Ok(json!({"queue":"snapshot"})),
        "sonora.search-play" | "sonora.search-add" => {
            let item = json!({"search":{"text":args["text"].as_str().ok_or(INVALID)?.trim(),"kind":args["kind"]}});
            let queue = if id == "sonora.search-play" {
                json!({"play":[item]})
            } else if let Some(position) = args.get("position") {
                json!({"at":{"items":[item],"position":position}})
            } else {
                json!({"add":[item]})
            };
            Ok(json!({"queue":queue}))
        }
        _ => Err(INVALID),
    }
}

fn socket() -> Result<PathBuf, &'static str> {
    if let Some(path) = std::env::var_os("SONORA_SOCKET").filter(|s| !s.is_empty()) {
        return Ok(path.into());
    }
    #[cfg(windows)]
    return Ok(PathBuf::from(r"\\.\pipe\sonora.sock"));
    #[cfg(unix)]
    {
        if let Some(dir) = std::env::var_os("XDG_RUNTIME_DIR").filter(|s| !s.is_empty()) {
            let path = PathBuf::from(dir).join("sonora.sock");
            if path.exists() {
                return Ok(path);
            }
        }
        Ok(std::env::var_os("XDG_CACHE_HOME")
            .filter(|s| !s.is_empty())
            .map(PathBuf::from)
            .or_else(|| std::env::home_dir().map(|home| home.join(".cache")))
            .ok_or(OFFLINE)?
            .join("sonora/sonora.sock"))
    }
}
fn track(entry: &Value) -> Value {
    let song = &entry["track"];
    let Some(name) = song["title"].as_str() else {
        return Value::Null;
    };
    let artists = song["artists"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(Value::as_str)
        .collect::<Vec<_>>()
        .join(", ");
    json!({"title":name,"artist":artists,"duration":song["duration"].as_u64()})
}
async fn exchange<S: tokio::io::AsyncRead + tokio::io::AsyncWrite + Unpin>(
    mut stream: S,
    body: Value,
) -> Result<Value, &'static str> {
    let line = format!("{{\"v\":2,\"body\":{body}}}\n");
    stream
        .write_all(line.as_bytes())
        .await
        .map_err(|_| OFFLINE)?;
    let mut response = vec![];
    BufReader::new(stream.take(LIMIT))
        .read_until(b'\n', &mut response)
        .await
        .map_err(|_| OFFLINE)?;
    if !response.ends_with(b"\n") {
        return Err("Respuesta de Sonora incompleta.");
    }
    let envelope: Value =
        serde_json::from_slice(&response).map_err(|_| "Respuesta de Sonora inválida.")?;
    if envelope["v"] != 2 {
        return Err("Se requiere Sonora con protocolo 2.");
    }
    let reply = &envelope["body"];
    if reply.get("failed").is_some() {
        return Err("Sonora rechazó la solicitud.");
    }
    if body["queue"] == "snapshot" {
        let queue = &reply["value"]["queue"];
        let items = queue["upcoming"]
            .as_array()
            .ok_or("Cola de Sonora inválida.")?
            .iter()
            .take(100)
            .map(track)
            .filter(|t| !t.is_null())
            .collect::<Vec<_>>();
        return Ok(json!({"current":track(&queue["current"]),"upcoming":items}));
    }
    if reply == "done" || reply.get("value").is_some() {
        return Ok(Value::Null);
    }
    Err("Respuesta de Sonora inválida.")
}
pub async fn execute(body: Value) -> Result<Value, &'static str> {
    tokio::time::timeout(Duration::from_secs(20), async {
        #[cfg(unix)]
        let stream = tokio::net::UnixStream::connect(socket()?)
            .await
            .map_err(|_| OFFLINE)?;
        #[cfg(windows)]
        let stream = tokio::net::windows::named_pipe::ClientOptions::new()
            .open(socket()?)
            .map_err(|_| OFFLINE)?;
        exchange(stream, body).await
    })
    .await
    .map_err(|_| "Sonora tardó demasiado.")?
}

#[tokio::test]
async fn queue_fixture_checks_protocol_and_private_fields() {
    let (app, server) = tokio::io::duplex(2048);
    let test = tokio::spawn(async move {
        let mut reader = BufReader::new(server);
        let mut line = String::new();
        reader.read_line(&mut line).await.unwrap();
        assert_eq!(line, "{\"v\":2,\"body\":{\"queue\":\"snapshot\"}}\n");
        let reply = json!({"v":2,"body":{"value":{"queue":{"current":{"track":{"title":"Test","artists":["A","B"],"path":"private"}},"upcoming":[]}}}});
        reader
            .get_mut()
            .write_all(format!("{reply}\n").as_bytes())
            .await
            .unwrap();
    });
    let data = exchange(app, json!({"queue":"snapshot"})).await.unwrap();
    assert_eq!(data["current"]["artist"], "A, B");
    assert!(data["current"].get("path").is_none());
    test.await.unwrap();
}
