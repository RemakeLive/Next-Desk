use super::*;
use axum::body::{Body, to_bytes};
use axum::http::Request;
use tower::ServiceExt;
const LOCAL: &str = "127.0.0.1:5178";
const LAN: &str = "192.168.1.11:5178";

async fn send(
    desk: &Shared,
    addr: &str,
    method: &str,
    route: &str,
    body: Value,
    token: &str,
) -> (u16, Value) {
    let endpoint = Endpoint::new(desk.clone(), addr.parse().unwrap());
    let mut req = Request::builder()
        .method(method)
        .uri(format!("/api/{route}"))
        .header("host", addr)
        .header("x-next-desk", "1")
        .header("origin", format!("http://{addr}"));
    if !token.is_empty() {
        req = req.header("authorization", format!("Bearer {token}"))
    }
    let res = crate::router(endpoint)
        .oneshot(req.body(Body::from(body.to_string())).unwrap())
        .await
        .unwrap();
    let status = res.status().as_u16();
    let bytes = to_bytes(res.into_body(), usize::MAX).await.unwrap();
    (status, serde_json::from_slice(&bytes).unwrap())
}

#[tokio::test]
async fn pairing_permissions_and_revocation() {
    let temp = tempfile::tempdir().unwrap();
    let shared = Desk::load(temp.path().join("board.json"), vec![LAN.parse().unwrap()]).unwrap();
    let controls = shared.lock().await.controls.clone();
    controls.lock().await.simulated = Some(vec![]);
    let call = |addr, method, route, body, token| send(&shared, addr, method, route, body, token);
    assert_eq!(call(LAN, "GET", "desk", Value::Null, "").await.0, 401);
    let (_, ticket) = call(LOCAL, "POST", "invite", json!({}), "").await;
    let code = ticket["urls"][0]
        .as_str()
        .unwrap()
        .split_once("#pair=")
        .unwrap()
        .1;
    let (_, auth) = call(LAN, "POST", "pair", json!({"code":code}), "").await;
    let token = auth["token"].as_str().unwrap();
    assert_eq!(
        call(LAN, "POST", "pair", json!({"code":code}), "").await.0,
        403
    );
    assert_eq!(call(LAN, "PUT", "desk", json!({}), token).await.0, 403);
    for route in ["apps", "mixer", "manage"] {
        assert_eq!(call(LAN, "GET", route, Value::Null, token).await.0, 403);
    }
    assert_eq!(call(LAN, "POST", "manage", json!({}), token).await.0, 403);
    assert_eq!(call(LAN, "POST", "reload", json!({}), token).await.0, 403);
    assert_eq!(
        call(LAN, "POST", "panel", json!({"plugin":"color"}), token)
            .await
            .0,
        403
    );
    assert_eq!(call(LAN, "GET", "catalog", Value::Null, "").await.0, 401);
    assert_eq!(call(LAN, "POST", "invite", json!({}), token).await.0, 403);
    let (status, mobile) = call(LAN, "GET", "desk", Value::Null, token).await;
    assert_eq!(status, 200);
    assert_eq!(mobile["host"], false);
    assert_eq!(
        call(LAN, "POST", "panel", json!({"plugin":"serein"}), token)
            .await
            .0,
        200
    );
    for command in ["sonora.play", "native.mic", "serein.restart"] {
        assert_eq!(
            call(
                LAN,
                "POST",
                "plugin",
                json!({"revision":0,"id":"serein","command":command,"args":{}}),
                token
            )
            .await
            .0,
            400
        );
    }
    assert_eq!(
        call(
            LAN,
            "POST",
            "plugin",
            json!({"revision":0,"plugin":"monitor","command":"monitor.read","args":{}}),
            token
        )
        .await
        .0,
        403
    );
    assert_eq!(
        call(
            LAN,
            "POST",
            "run",
            json!({"revision":0,"id":"mic","action":"play"}),
            token
        )
        .await
        .0,
        200
    );
    assert_eq!(
        controls.lock().await.simulated.as_ref().unwrap(),
        &[Action::Mic]
    );
    assert_eq!(call(LOCAL, "POST", "revoke", json!({}), "").await.0, 200);
    assert_eq!(call(LAN, "GET", "desk", Value::Null, token).await.0, 401);
}

#[tokio::test]
async fn reject_foreign_origin_and_loopback_spoofing() {
    let temp = tempfile::tempdir().unwrap();
    let shared = Desk::load(temp.path().join("board.json"), vec![]).unwrap();
    let mut headers = HeaderMap::new();
    headers.insert("host", LOCAL.parse().unwrap());
    headers.insert("x-next-desk", "1".parse().unwrap());
    let local = Endpoint::new(shared.clone(), LOCAL.parse().unwrap());
    let remote = Endpoint::new(shared, LAN.parse().unwrap());
    assert!(local.check(&headers).is_ok());
    assert!(remote.check(&headers).is_err());
    headers.insert("origin", "https://example.org".parse().unwrap());
    assert!(local.check(&headers).is_err());
}

#[tokio::test]
async fn atomic_save_reload_and_shared_values() {
    let temp = tempfile::tempdir().unwrap();
    let file = temp.path().join("board.json");
    let shared = Desk::load(file.clone(), vec![]).unwrap();
    let call = |method, route, body| send(&shared, LOCAL, method, route, body, "");
    let (_, mut data) = call("POST", "run", json!({"id":"counter","revision":0})).await;
    assert_eq!(data["values"]["counter"], 1);
    data["board"]["title"] = json!("Pruebas");
    let (_, mut saved) = call("PUT", "desk", data.clone()).await;
    assert_eq!(saved["revision"], 1);
    assert_eq!(saved["values"]["counter"], 1);
    assert_eq!(call("PUT", "desk", data).await.0, 409);
    assert_eq!(
        call("POST", "run", json!({"id":"mic","revision":0}))
            .await
            .0,
        409
    );
    let timer = json!({"id":"timer","revision":1});
    assert!(
        call("POST", "run", timer.clone()).await.1["values"]["timer"]
            .as_u64()
            .unwrap()
            > now_ms()
    );
    assert_eq!(call("POST", "run", timer).await.1["values"]["timer"], 0);
    saved["board"]["pads"][9]["action"] = json!("mute");
    let (status, result) = call("PUT", "desk", saved).await;
    assert_eq!(status, 200);
    assert!(result["values"]["counter"].is_null());
    let reloaded = Desk::load(file, vec![]).unwrap();
    assert_eq!(
        reloaded.lock().await.snapshot(true)["board"],
        result["board"]
    );
}

#[test]
fn reject_invalid_pads() {
    for (field, value) in [
        ("action", "exec"),
        ("id", "play"),
        ("color", "url(test)"),
        ("id", "constructor"),
        ("timer", "-5"),
        ("link", "javascript:alert(1)"),
    ] {
        let mut board: Value =
            serde_json::from_str(include_str!("../../plugins/default.json")).unwrap();
        let first = &mut board["pads"][0];
        if field == "timer" || field == "link" {
            first["action"] = json!(field);
            first["value"] = json!(value)
        } else {
            first[field] = json!(value)
        }
        assert!(
            !serde_json::from_value::<Board>(board)
                .is_ok_and(|b| b.validate(&Registry::installed().unwrap()).is_ok())
        )
    }
}

#[tokio::test]
async fn pages_and_legacy_boards() {
    let dir = tempfile::tempdir().unwrap();
    let desk = Desk::load(dir.path().join("board.json"), vec![]).unwrap();
    let mut board: Value =
        serde_json::from_str(include_str!("../../plugins/default.json")).unwrap();
    let put = |b: Value, r: u64| {
        send(
            &desk,
            LOCAL,
            "PUT",
            "desk",
            json!({"board":b,"revision":r}),
            "",
        )
    };
    board["pads"]
        .as_array_mut()
        .unwrap()
        .retain(|p| p["action"] != "page");
    board["pages"] = json!([]);
    let (status, result) = put(board.clone(), 0).await;
    assert_eq!(status, 200);
    assert_eq!(result["board"]["columns"], 4);
    let mut pad = board["pads"][0].clone();
    pad["action"] = json!("counter");
    board["pages"] = json!([{"id":"live","title":"Live","pads":[pad]}]);
    assert_eq!(put(board.clone(), 1).await.0, 400);
    board["pages"][0]["pads"][0]["id"] = json!("secondary");
    board["pads"][0]["action"] = json!("page");
    board["pads"][0]["value"] = json!("missing");
    assert_eq!(put(board.clone(), 1).await.0, 400);
    board["pads"][0]["value"] = json!("live");
    assert_eq!(put(board, 1).await.0, 200);
    let (_, result) = send(
        &desk,
        LOCAL,
        "POST",
        "run",
        json!({"id":"secondary","revision":2}),
        "",
    )
    .await;
    assert_eq!(result["values"]["secondary"], 1);
}

#[tokio::test]
async fn changing_network_is_host_only_and_disconnects_previous_sessions() {
    let temp = tempfile::tempdir().unwrap();
    let desk = Desk::load(temp.path().join("board.json"), vec![LAN.parse().unwrap()]).unwrap();
    let call = |addr, method, route, body, token| send(&desk, addr, method, route, body, token);
    let code = call(LOCAL, "POST", "invite", json!({}), "").await.1;
    let code = code["urls"][0]
        .as_str()
        .unwrap()
        .split_once("#pair=")
        .unwrap()
        .1;
    let auth = call(LAN, "POST", "pair", json!({"code":code}), "").await.1;
    let token = auth["token"].as_str().unwrap();
    assert_eq!(
        call(LAN, "PUT", "lan", json!({"enabled":false}), token)
            .await
            .0,
        403
    );
    assert_eq!(call(LAN, "GET", "lan", Value::Null, token).await.0, 403);
    for ip in ["127.0.0.1", "0.0.0.0", "192.0.2.1"] {
        assert_eq!(
            call(
                LOCAL,
                "PUT",
                "lan",
                json!({"enabled":true,"address":ip,"port":5178}),
                ""
            )
            .await
            .0,
            400
        );
    }
    assert_eq!(call(LAN, "GET", "desk", Value::Null, token).await.0, 200);
    let data = call(LOCAL, "PUT", "lan", json!({"enabled":false}), "")
        .await
        .1;
    assert_eq!(data["active"], json!([]));
    assert_eq!(data["devices"], 0);
    assert_eq!(call(LAN, "GET", "desk", Value::Null, token).await.0, 403);
    assert_eq!(call(LOCAL, "GET", "desk", Value::Null, "").await.0, 200);
}

#[tokio::test]
async fn limiting_listeners_releases_only_removed_ports() {
    let temp = tempfile::tempdir().unwrap();
    let desk = Desk::load(temp.path().join("board.json"), vec![]).unwrap();
    let mut state = desk.lock().await;
    let mut open = || {
        let listener = bind_lan("127.0.0.1:0".parse().unwrap()).unwrap();
        let addr = listener.local_addr().unwrap();
        state.attach(&desk, addr, listener);
        addr
    };
    let first = open();
    let second = open();
    state.restrict_lan(Some(second));
    tokio::task::yield_now().await;
    let _first_reused = bind_lan(first).unwrap();
    assert!(bind_lan(second).is_err());
    assert_eq!(state.addresses, [second]);
    state.restrict_lan(None);
    tokio::task::yield_now().await;
    let _second_reused = bind_lan(second).unwrap();
    assert!(state.addresses.is_empty());
    assert!(state.servers.is_empty());
}

#[tokio::test]
async fn migrate_legacy_settings_to_a_single_position_on_each_page() {
    let temp = tempfile::tempdir().unwrap();
    let desk = Desk::load(temp.path().join("board.json"), vec![]).unwrap();
    let key = json!({"action":"settings","id":"prefs","color":"#ffffff","label":"Preferences"});
    let board = json!({"title":"Desk","pads":[key,key],
        "pages":[{"id":"empty","title":"Empty","settingsIndex":57,"pads":[]}]});
    let (status, data) = send(
        &desk,
        LOCAL,
        "PUT",
        "desk",
        json!({"revision":0,"board":board}),
        "",
    )
    .await;
    assert_eq!(status, 200);
    assert_eq!(data["board"]["pads"], json!([]));
    assert_eq!(data["board"]["settingsIndex"], 0);
    assert_eq!(data["board"]["pages"][0]["settingsIndex"], 0);
}
