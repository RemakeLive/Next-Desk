// OBS WebSocket v5. Requests come from the bundled catalog, never raw browser input.
use base64::{Engine, engine::general_purpose::STANDARD};
use futures_util::{SinkExt, StreamExt};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::time::Duration;
use tokio_tungstenite::{WebSocketStream, connect_async, tungstenite::Message};

const BAD: &str = "Respuesta de OBS inválida.";
const OFFLINE: &str = "Comprueba el puerto y el servidor WebSocket de OBS.";
const AUTH: &str = "Comprueba NEXT_DESK_OBS_PASSWORD en el equipo.";

async fn receive<S: tokio::io::AsyncRead + tokio::io::AsyncWrite + Unpin>(
    socket: &mut WebSocketStream<S>,
    op: u8,
) -> Result<Value, &'static str> {
    loop {
        let msg = socket.next().await.ok_or(OFFLINE)?.map_err(|_| OFFLINE)?;
        match msg {
            Message::Ping(_) | Message::Pong(_) => continue,
            Message::Close(_) if op == 2 => return Err(AUTH),
            Message::Text(text) => {
                let mut data: Value = serde_json::from_str(&text).map_err(|_| BAD)?;
                if data["op"] != op {
                    return Err(BAD);
                }
                return Ok(data["d"].take());
            }
            _ => return Err(BAD),
        }
    }
}
async fn send(port: u16, password: Option<String>, request: Value) -> Result<Value, &'static str> {
    let (mut socket, _) = connect_async(format!("ws://127.0.0.1:{port}"))
        .await
        .map_err(|_| OFFLINE)?;
    let hello = receive(&mut socket, 0).await?;
    let mut identify = json!({"rpcVersion":1,"eventSubscriptions":0});
    if let Some(auth) = hello.get("authentication") {
        let password = password.ok_or(AUTH)?;
        let salt = auth["salt"].as_str().ok_or(BAD)?;
        let challenge = auth["challenge"].as_str().ok_or(BAD)?;
        let secret = STANDARD.encode(Sha256::digest(password + salt));
        identify["authentication"] = json!(STANDARD.encode(Sha256::digest(secret + challenge)));
    }
    socket
        .send(Message::text(json!({"op":1,"d":identify}).to_string()))
        .await
        .map_err(|_| OFFLINE)?;
    receive(&mut socket, 2).await?;
    socket
        .send(Message::text(json!({"op":6,"d":request}).to_string()))
        .await
        .map_err(|_| OFFLINE)?;
    let reply = receive(&mut socket, 7).await?;
    if reply["requestId"] != request["requestId"] || reply["requestType"] != request["requestType"]
    {
        return Err(BAD);
    }
    if reply["requestStatus"]["result"] != true {
        return Err("OBS rechazó la acción. Revisa los parámetros y el estado de OBS.");
    }
    Ok(Value::Null)
}

pub async fn execute(request: Value) -> Result<Value, &'static str> {
    let port = std::env::var("NEXT_DESK_OBS_PORT")
        .ok()
        .and_then(|s| s.parse::<u16>().ok())
        .filter(|n| *n > 0)
        .ok_or("Configura NEXT_DESK_OBS_PORT para activar OBS.")?;
    let password = std::env::var("NEXT_DESK_OBS_PASSWORD").ok();
    tokio::time::timeout(Duration::from_secs(6), send(port, password, request))
        .await
        .map_err(|_| OFFLINE)?
}

#[tokio::test]
async fn scene_against_local_fixture() {
    let server = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let port = server.local_addr().unwrap().port();
    let fixture = tokio::spawn(async move {
        let (client, _) = server.accept().await.unwrap();
        let mut ws = tokio_tungstenite::accept_async(client).await.unwrap();
        ws.send(Message::text(json!({"op":0,"d":{"rpcVersion":1,"authentication":{"challenge":"example","salt":"fixture"}}}).to_string())).await.unwrap();
        let id = receive(&mut ws, 1).await.unwrap();
        assert_eq!(id["rpcVersion"], 1);
        assert_eq!(id["authentication"].as_str().unwrap().len(), 44);
        ws.send(Message::text(r#"{"op":2,"d":{"negotiatedRpcVersion":1}}"#))
            .await
            .unwrap();
        let action = receive(&mut ws, 6).await.unwrap();
        assert_eq!(action["requestType"], "SetCurrentProgramScene");
        assert_eq!(action["requestData"]["sceneName"], "Test");
        ws.send(Message::text(json!({"op":7,"d":{"requestId":"next-desk","requestType":"SetCurrentProgramScene","requestStatus":{"result":true}}}).to_string())).await.unwrap();
    });
    let request = json!({"requestType":"SetCurrentProgramScene","requestId":"next-desk","requestData":{"sceneName":"Test"}});
    send(port, Some("example".into()), request).await.unwrap();
    fixture.await.unwrap();
}

pub fn allowed(rpc: &Value) -> bool {
    matches!(
        rpc.as_str(),
        Some(
            "SetCurrentProgramScene"
                | "TriggerHotkeyByName"
                | "StartRecord"
                | "StopRecord"
                | "ToggleRecord"
                | "PauseRecord"
                | "ResumeRecord"
                | "ToggleRecordPause"
                | "StartStream"
                | "StopStream"
                | "ToggleStream"
                | "StartVirtualCam"
                | "StopVirtualCam"
                | "ToggleVirtualCam"
        )
    )
}
