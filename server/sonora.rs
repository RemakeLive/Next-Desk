// Adapted from RemakeLive/plugins-example-tiktools, plugins/sonora (MIT).
// Only the protocol adapter touches the playback socket. Never accept raw requests.
use serde_json::{Value, json};
use std::{path::PathBuf, time::Duration};
use tokio::io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader};

use rand::distr::{Alphanumeric, SampleString};
use std::{
    collections::HashMap,
    sync::{LazyLock, Mutex},
    time::Instant,
};
type HitLinks = HashMap<String, (Instant, String)>;
static RESULTS: LazyLock<Mutex<HitLinks>> = LazyLock::new(|| Mutex::new(HashMap::new()));
const EXPIRED: &str = "Resultado caducado. Vuelve a buscar.";

// Return short-lived random handles, never arbitrary provider URLs supplied by a browser.
fn hits(value: &Value) -> Result<Value, &'static str> {
    let items = value.as_array().ok_or(INVALID)?;
    let mut links = RESULTS.lock().map_err(|_| INVALID)?;
    links.retain(|_, (created, _)| created.elapsed() < Duration::from_secs(600));
    let mut found = Vec::new();
    for hit in items.iter().take(40) {
        let Some(kind @ ("song" | "album" | "playlist" | "artist")) = hit["kind"].as_str() else {
            continue;
        };
        let Some(title) = hit["title"].as_str() else {
            continue;
        };
        let ticket = hit["link"]
            .as_str()
            .filter(|s| !s.is_empty() && s.len() <= 4096)
            .map(|s| {
                if links.len() >= 1600
                    && let Some(oldest) = links
                        .iter()
                        .min_by_key(|(_, v)| v.0)
                        .map(|(k, _)| k.clone())
                {
                    links.remove(&oldest);
                }
                let key = Alphanumeric.sample_string(&mut rand::rng(), 32);
                links.insert(key.clone(), (Instant::now(), s.to_owned()));
                key
            });
        found.push(json!({"title":title,"kind":kind,"artist":hit["by"].as_str().unwrap_or_default(),"duration":hit["duration"].as_u64(),"ticket":ticket}));
    }
    Ok(json!(found))
}

// Use the same temporary handles as search, with a bounded share of the ticket cache.
fn home(value: &Value) -> Result<Value, &'static str> {
    let mut sections = Vec::new();
    for section in value.as_array().ok_or(INVALID)?.iter().take(24) {
        let title = section["title"].as_str().ok_or(INVALID)?;
        let items = hits(&section["items"])?;
        if items.as_array().is_some_and(|list| !list.is_empty()) {
            sections.push(json!({"title": title, "items": items}));
        }
    }
    Ok(Value::Array(sections))
}

const INVALID: &str = "Parámetros de Sonora inválidos.";
const OFFLINE: &str = "Sonora no está disponible.";
const LIMIT: u64 = 1024 * 1024;
pub fn supports(handler: &str) -> bool {
    matches!(
        handler,
        "sonora.play"
            | "sonora.pause"
            | "sonora.previous"
            | "sonora.next"
            | "sonora.home"
            | "sonora.queue"
            | "sonora.search"
            | "sonora.play-hit"
            | "sonora.add-hit"
            | "sonora.next-hit"
            | "sonora.search-add"
            | "sonora.search-play"
    )
}
pub fn request(id: &str, args: &Value) -> Result<Value, &'static str> {
    match id {
        "sonora.play" | "sonora.pause" | "sonora.previous" | "sonora.next" => {
            Ok(json!({"playback":&id[7..]}))
        }
        "sonora.search" => Ok(
            json!({"search":{"text":args["text"].as_str().ok_or(INVALID)?.trim(),"kind":args["filter"],"limit":40}}),
        ),
        "sonora.play-hit" | "sonora.add-hit" | "sonora.next-hit" => {
            let ticket = args["ticket"].as_str().ok_or(INVALID)?;
            let links = RESULTS.lock().map_err(|_| INVALID)?;
            let (_, link) = links
                .get(ticket)
                .filter(|(t, _)| t.elapsed() < Duration::from_secs(600))
                .ok_or(EXPIRED)?;
            let op = match id {
                "sonora.play-hit" => "play",
                "sonora.next-hit" => "play-next",
                _ => "add",
            };
            Ok(json!({"queue":{(op):[{"link":link}]}}))
        }
        "sonora.home" => Ok(json!("home")),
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
    if body == "home" {
        if matches!(reply["failed"].as_str(), Some("malformed" | "unsupported")) {
            return Err("Esta versión de Sonora no ofrece Inicio.");
        }
        if reply.get("failed").is_none() {
            return home(&reply["value"]["home"]);
        }
    }
    if reply.get("failed").is_some() {
        return Err("Sonora rechazó la solicitud.");
    }
    if body.get("search").is_some() {
        return hits(&reply["value"]["hits"]);
    }
    if body["playback"] == "current-track" {
        let current = &reply["value"]["current"];
        return Ok(
            json!({"track":track(current),"state":current["state"].as_str(),"position":current["position"].as_u64()}),
        );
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
    if body["queue"] != "snapshot" {
        let seconds = if body.get("search").is_some() { 8 } else { 20 };
        return query(body, seconds).await;
    }
    // The queue alone carries no playback state. Keep it usable on older players.
    let mut snapshot = query(body, 4).await?;
    if let Ok(playing) = query(json!({"playback":"current-track"}), 2).await {
        merge_playback(&mut snapshot, playing);
    }
    Ok(snapshot)
}

fn merge_playback(snapshot: &mut Value, mut playback: Value) {
    // The queue holds estimated durations. Use the newer transport reading as
    // a unit, so its position and state always belong to the displayed title.
    if playback["track"].is_object() && playback["position"].is_u64() {
        snapshot["current"] = playback["track"].take();
        snapshot["position"] = playback["position"].take();
        snapshot["state"] = playback["state"].take();
    }
}

#[test]
fn transport_owns_progress_even_when_queue_rounds_durations() {
    let mut snapshot =
        json!({"current":{"title":"Track","duration":191},"upcoming":[{"title":"Next"}]});
    merge_playback(
        &mut snapshot,
        json!({"track":{"title":"Track","duration":190},"position":184,"state":"playing"}),
    );
    assert_eq!(snapshot["current"]["duration"], 190);
    assert_eq!(snapshot["position"], 184);
    assert_eq!(snapshot["state"], "playing");
    assert_eq!(snapshot["upcoming"][0]["title"], "Next");
    let prev = snapshot.clone();
    merge_playback(&mut snapshot, Value::Null);
    assert_eq!(snapshot, prev);
}

async fn query(body: Value, seconds: u64) -> Result<Value, &'static str> {
    tokio::time::timeout(Duration::from_secs(seconds), async {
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
async fn home_uses_search_tickets_and_keeps_provider_data_private() {
    let (app, mut server) = tokio::io::duplex(2048);
    let body = request("sonora.home", &json!({})).unwrap();
    assert_eq!(body, "home");
    let reply = json!({"v":2,"body":{"value":{"home":[
        {"title":"Mixes","items":[{"title":"Daily","kind":"playlist","by":"DJ","id":"private","link":"provider:mix"}]},
        {"title":"Empty","items":[]}
    ]}}});
    server
        .write_all(format!("{reply}\n").as_bytes())
        .await
        .unwrap();
    let sections = exchange(app, body).await.unwrap();
    assert_eq!(sections.as_array().unwrap().len(), 1);
    assert_eq!(sections[0]["title"], "Mixes");
    let hit = &sections[0]["items"][0];
    assert_eq!(hit["artist"], "DJ");
    assert!(!sections.to_string().contains("private"));
    assert!(!sections.to_string().contains("provider:mix"));
    assert_eq!(
        request("sonora.play-hit", hit).unwrap(),
        json!({"queue":{"play":[{"link":"provider:mix"}]}})
    );
    assert_eq!(home(&json!([])).unwrap(), json!([]));
    assert!(home(&json!([{"title":"Broken"}])).is_err());
}

#[tokio::test]
async fn older_players_can_refuse_home() {
    let (app, mut server) = tokio::io::duplex(2048);
    let reply = json!({"v":2,"body":{"failed":"malformed"}});
    server
        .write_all(format!("{reply}\n").as_bytes())
        .await
        .unwrap();
    assert_eq!(
        exchange(app, json!("home")).await.unwrap_err(),
        "Esta versión de Sonora no ofrece Inicio."
    );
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

#[test]
fn result_selection_preserves_identity_without_browser_supplied_links() {
    let data=hits(&json!([{"kind":"song","title":"Same","by":"A","link":"first"},{"kind":"song","title":"Same","by":"B","link":"second","path":"private"}])).unwrap();
    assert!(data[1].get("link").is_none());
    assert!(data[1].get("path").is_none());
    assert_eq!(
        request("sonora.next-hit", &data[1]).unwrap(),
        json!({"queue":{"play-next":[{"link":"second"}]}})
    );
    assert!(request("sonora.add-hit", &json!({"ticket":"forged"})).is_err());
    assert_eq!(
        request("sonora.search", &json!({"text":"Same"})).unwrap(),
        json!({"search":{"text":"Same","kind":null,"limit":40}})
    );
}
