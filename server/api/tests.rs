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
    let (status, board) = call(LAN, "GET", "desk", Value::Null, token).await;
    assert_eq!(status, 200);
    assert_eq!(board["host"], false);
    assert_eq!(board["panelShortcuts"], json!([]));
    assert_eq!(board["unavailablePanels"], json!(["obs"]));
    assert_eq!(
        call(LAN, "POST", "obs", json!({"op":"events"}), token)
            .await
            .0,
        403
    );
    for operation in ["GetStreamStatus", "GetStreamServiceSettings"] {
        assert_eq!(
            call(
                LAN,
                "POST",
                "obs",
                json!({"op":"call","operation":operation}),
                token
            )
            .await
            .0,
            403
        );
    }
    assert_eq!(
        call(LAN, "POST", "pair", json!({"code":code}), "").await.0,
        403
    );
    assert_eq!(call(LAN, "PUT", "desk", json!({}), token).await.0, 403);
    for route in ["apps", "mixer", "manage", "devices"] {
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
    board["pages"]
        .as_array_mut()
        .unwrap()
        .push(json!({"id":"extra","title":"Extra","pads":[]}));
    let (status, data) = put(board, 1).await;
    assert_eq!(status, 200);
    assert_eq!(data["board"]["pages"][0]["kind"], "folder");
    assert_eq!(data["board"]["pages"][1]["kind"], "page");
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
    let mut saved = data["board"].clone();
    saved["pads"][0]["value"] = json!("extra");
    let (status, updated) = put(saved, 2).await;
    assert_eq!(status, 200);
    assert_eq!(updated["board"]["pages"][0]["kind"], "folder");
    assert_eq!(updated["board"]["pages"][1]["kind"], "page");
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

#[tokio::test]
async fn icons_are_host_registered_and_persist_only_with_referencing_buttons() {
    use base64::{Engine, engine::general_purpose::STANDARD};
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("board.json");
    let shared = Desk::load(file.clone(), vec![LAN.parse().unwrap()]).unwrap();
    let call = |method, route, body| send(&shared, LOCAL, method, route, body, "");
    let mut png = vec![];
    {
        let encoder = png::Encoder::new(&mut png, 1, 1);
        let mut writer = encoder.write_header().unwrap();
        writer.write_image_data(&[123]).unwrap();
    }
    let image = format!("data:image/png;base64,{}", STANDARD.encode(&png));
    let payload = json!({"image":image});
    for bad in [
        "https://example.org/icon.png",
        "data:image/png;base64,YWJj",
        "data:image/svg+xml;base64,YWJj",
    ] {
        assert_eq!(call("POST", "icons", json!({"image":bad})).await.0, 400);
    }
    let (status, entry) = call("POST", "icons", payload.clone()).await;
    assert_eq!(status, 200);
    let id = entry["id"].as_str().unwrap();
    assert_eq!(id.len(), 64);
    assert_eq!(call("POST", "icons", payload.clone()).await.1, entry);
    assert_eq!(call("GET", "icons", Value::Null).await.1, json!({}));
    let (_, mut draft) = call("GET", "desk", Value::Null).await;
    draft["board"]["pads"][0]["imageId"] = json!(id);
    assert_eq!(call("PUT", "desk", draft.clone()).await.0, 400);
    draft["board"]["icons"] = json!({id:image});
    let (status, saved) = call("PUT", "desk", draft).await;
    assert_eq!(status, 200);
    assert!(saved["board"].get("icons").is_none());
    let reloaded = Desk::load(file, vec![]).unwrap();
    assert_eq!(
        send(&reloaded, LOCAL, "GET", "icons", Value::Null, "")
            .await
            .1[id],
        image
    );
    let token = "test-device";
    shared
        .lock()
        .await
        .phones
        .insert(token.into(), Instant::now() + Duration::from_secs(60));
    assert_eq!(
        send(&shared, LAN, "GET", "icons", Value::Null, token)
            .await
            .1[id],
        image
    );
    assert_eq!(
        send(&shared, LAN, "POST", "icons", payload, token).await.0,
        403
    );
    let mut next = saved;
    next["board"]["pads"][0]
        .as_object_mut()
        .unwrap()
        .remove("imageId");
    next["board"]["icons"] = json!({id:image});
    assert_eq!(call("PUT", "desk", next).await.0, 200);
    assert_eq!(call("GET", "icons", Value::Null).await.1, json!({}));
}

#[tokio::test]
async fn obs_permissions_require_explicit_grant_and_owner_manages_device() {
    let dir = tempfile::tempdir().unwrap();
    let shared = Desk::load(dir.path().join("desk.json"), vec![LAN.parse().unwrap()]).unwrap();
    shared.lock().await.obs = Arc::new(obs::Client::new(None, None));
    let call = |addr, method, route, body, token| send(&shared, addr, method, route, body, token);
    assert_eq!(
        call(LOCAL, "POST", "invite", json!({"obsScopes":["owner"]}), "")
            .await
            .0,
        400
    );
    let pair = |urls: Value| {
        urls[0]
            .as_str()
            .unwrap()
            .rsplit_once('=')
            .unwrap()
            .1
            .to_owned()
    };
    let (_, invite) = call(LOCAL, "POST", "invite", json!({"obsScopes":["read"]}), "").await;
    let code = pair(invite["urls"].clone());
    let (_, paired) = call(
        LAN,
        "POST",
        "pair",
        json!({"code":code,"obsScopes":["stream"]}),
        "",
    )
    .await;
    let bearer = paired["token"].as_str().unwrap();
    assert_eq!(
        call(
            LAN,
            "POST",
            "obs",
            json!({"op":"call","operation":"GetStreamServiceSettings"}),
            bearer
        )
        .await
        .0,
        403,
    );
    assert_eq!(
        call(LAN, "POST", "obs", json!({"op":"events"}), bearer)
            .await
            .0,
        200
    );
    assert_eq!(
        call(
            LAN,
            "POST",
            "obs",
            json!({"op":"call","operation":"StartStream"}),
            bearer
        )
        .await
        .0,
        403
    );
    assert_eq!(
        call(
            LAN,
            "POST",
            "obs",
            json!({"op":"call","operation":"CallVendorRequest"}),
            bearer
        )
        .await
        .0,
        403
    );
    assert_eq!(
        call(
            LAN,
            "POST",
            "obs",
            json!({"op":"call","requestType":"GetStats"}),
            bearer
        )
        .await
        .0,
        400
    );
    assert_eq!(
        call(LAN, "GET", "obs-devices", Value::Null, bearer).await.0,
        403
    );
    let (_, registry) = call(LOCAL, "GET", "obs-devices", Value::Null, "").await;
    let id = registry["devices"][0]["id"].as_str().unwrap();
    assert_ne!(id, bearer);
    for (version, scopes) in [json!(["read"]), json!(["read", "audio"]), json!(["read"])]
        .into_iter()
        .enumerate()
    {
        assert_eq!(
            call(
                LOCAL,
                "POST",
                "obs-devices",
                json!({"id":id,"scopes":scopes}),
                ""
            )
            .await
            .0,
            200
        );
        let (_, snapshot) = call(LAN, "GET", "desk", Value::Null, bearer).await;
        assert_eq!(snapshot["pluginGrantVersion"], version);
        assert_eq!(snapshot["revision"], 0);
        let (_, events) = call(LAN, "POST", "obs", json!({"op":"events"}), bearer).await;
        assert_eq!(events["grantRevision"], version);
        let (_, inventory) = call(LAN, "POST", "obs", json!({"op":"inventory"}), bearer).await;
        assert_eq!(inventory["grantRevision"], version);
        let audio = inventory["operations"]
            .as_array()
            .unwrap()
            .iter()
            .find(|r| r["name"] == "SetInputMute")
            .unwrap();
        assert_eq!(audio["permitted"], version == 1);
    }
    let old_grant = shared.lock().await.obs_access(false, Some(bearer)).unwrap();
    assert_eq!(
        call(
            LOCAL,
            "POST",
            "obs-devices",
            json!({"id":id,"scopes":["audio"]}),
            ""
        )
        .await
        .0,
        200
    );
    assert!(!old_grant.active());
    assert_eq!(
        call(LAN, "POST", "obs", json!({"op":"events"}), bearer)
            .await
            .0,
        403
    );
    let (_, desk) = call(LAN, "GET", "desk", Value::Null, bearer).await;
    assert_eq!(desk["host"], false);
    assert_eq!(desk["pluginGrantVersion"], 3);
    assert_eq!(
        call(
            LOCAL,
            "POST",
            "obs-devices",
            json!({"id":id,"revoke":true}),
            ""
        )
        .await
        .0,
        200
    );
    assert_eq!(
        call(LAN, "POST", "obs", json!({"op":"inventory"}), bearer)
            .await
            .0,
        401
    );
}

#[tokio::test]
async fn obs_grant_change_after_toggle_dispatch_warns_before_retry() {
    change_grant_after_dispatch(&["ToggleRecord"], false).await;
}

#[tokio::test]
async fn obs_grant_change_after_mixed_batch_dispatch_warns_before_retry() {
    change_grant_after_dispatch(&["GetRecordStatus", "ToggleRecord"], false).await;
}

#[tokio::test]
async fn obs_grant_change_after_success_hides_reply_and_warns_before_retry() {
    change_grant_after_dispatch(&["ToggleRecord"], true).await;
}

#[tokio::test]
async fn obs_grant_change_after_read_dispatch_does_not_warn_about_writes() {
    change_grant_after_dispatch(&["GetRecordStatus"], false).await;
}

async fn change_grant_after_dispatch(operations: &[&str], answered: bool) {
    use obs::tests::{answer, handshake_with, pull};
    let dir = tempfile::tempdir().unwrap();
    let shared = Desk::load(dir.path().join("desk.json"), vec![LAN.parse().unwrap()]).unwrap();
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    shared.lock().await.obs = Arc::new(obs::Client::new(
        Some(listener.local_addr().unwrap().port()),
        Some("example".into()),
    ));
    let host = |route, body| send(&shared, LOCAL, "POST", route, body, "");
    let (_, invite) = host("invite", json!({"grants":{"obs":["read","record"]}})).await;
    let code = invite["urls"][0]
        .as_str()
        .unwrap()
        .rsplit_once('=')
        .unwrap()
        .1;
    let (_, paired) = send(&shared, LAN, "POST", "pair", json!({"code":code}), "").await;
    let token = paired["token"].as_str().unwrap();
    let (_, devices) = send(&shared, LOCAL, "GET", "devices", Value::Null, "").await;
    let device = &devices["devices"][0];
    let panel = |args: Value| {
        let body = json!({"revision":0,"id":"@panel:obs","plugin":"obs","command":"obs.control","args":args});
        send(&shared, LAN, "POST", "plugin", body, token)
    };
    let (status, denied) = panel(json!({"op":"call","operation":"StartStream"})).await;
    assert_eq!(status, 403);
    assert_ne!(denied["uncertain"], true);

    let args = if operations.len() == 1 {
        json!({"op":"call","operation":operations[0]})
    } else {
        let calls: Vec<_> = operations
            .iter()
            .map(|op| json!({"operation":op}))
            .collect();
        json!({"op":"batch","calls":calls})
    };
    // Poll the phone request only until the peer observes the actual RPC.
    let pending = panel(args);
    tokio::pin!(pending);
    let (mut socket, rpc) = tokio::select! {
        result = &mut pending => panic!("request finished before dispatch: {result:?}"),
        observed = async {
            let mut socket = handshake_with(&listener, operations).await;
            let (op, rpc) = pull(&mut socket).await;
            if operations.len() == 1 {
                assert_eq!(op, 6);
                assert_eq!(rpc["requestType"], operations[0]);
            } else {
                assert_eq!(op, 8);
                assert_eq!(rpc["requests"].as_array().unwrap().len(), operations.len());
                for (i, name) in operations.iter().enumerate() {
                    assert_eq!(rpc["requests"][i]["requestType"], *name);
                }
            }
            (socket, rpc)
        } => observed,
    };
    if answered {
        answer(&mut socket, &rpc, json!({"outputActive":true})).await;
        // The serial worker must have queued the reply before it can finish
        // this inventory request. Keep the original HTTP handler paused.
        let (_, inventory) = host("obs", json!({"op":"inventory"})).await;
        assert_eq!(inventory["connected"], true);
        assert!(inventory.get("connectionError").is_none());
    }
    // Retaining record still invalidates every request using the old grant.
    let change = json!({"id":device["id"],"version":device["version"],"grants":{"obs":["record"]}});
    assert_eq!(host("devices", change).await.0, 200);
    let (status, body) = tokio::time::timeout(Duration::from_secs(2), pending)
        .await
        .unwrap();
    assert_eq!(status, 403);
    assert!(body.get("data").is_none() && body.get("results").is_none());
    assert!(!body.to_string().contains("outputActive"));
    if operations.contains(&"ToggleRecord") {
        assert_eq!(body["uncertain"], true, "{body}");
        assert!(body["error"].as_str().unwrap().contains("Check OBS before"));
    } else {
        assert_ne!(body["uncertain"], true);
    }
}

#[tokio::test]
async fn stale_grant_edits_and_invitations_cannot_restore_permissions() {
    let dir = tempfile::tempdir().unwrap();
    let shared = Desk::load(dir.path().join("desk.json"), vec![LAN.parse().unwrap()]).unwrap();
    let host = |route, body| send(&shared, LOCAL, "POST", route, body, "");
    let devices = || send(&shared, LOCAL, "GET", "devices", Value::Null, "");
    let catalog = shared.lock().await.catalog_version.clone();
    let invite = json!({"catalogVersion":catalog,"grants":{"obs":["read","record"]}});
    let (status, ticket) = host("invite", invite.clone()).await;
    assert_eq!(status, 200);
    let code = ticket["urls"][0]
        .as_str()
        .unwrap()
        .rsplit_once('=')
        .unwrap()
        .1;
    let (status, paired) = send(&shared, LAN, "POST", "pair", json!({"code":code}), "").await;
    assert_eq!(status, 200);
    let old = devices().await.1["devices"][0].clone();
    assert_eq!(old["version"], 0);
    let edit = json!({"id":old["id"],"version":old["version"],"grants":{"obs":["read"]}});
    let (status, saved) = host("devices", edit).await;
    assert_eq!(status, 200);
    assert_eq!(saved["version"], 1);
    assert_eq!(host("devices", old.clone()).await.0, 409);
    let unversioned = json!({"id":old["id"],"grants":old["grants"]});
    assert_eq!(host("devices", unversioned).await.0, 409);
    let current = devices().await.1["devices"][0].clone();
    assert_eq!(current["version"], saved["version"]);
    assert_eq!(current["grants"]["obs"], json!(["read"]));
    assert_eq!(host("reload", json!({})).await.0, 200);
    assert_eq!(host("invite", invite).await.0, 409);
    let revoke = json!({"id":old["id"],"version":old["version"],"revoke":true});
    assert_eq!(host("devices", revoke).await.0, 200);
    let token = paired["token"].as_str().unwrap();
    assert_eq!(
        send(&shared, LAN, "GET", "desk", Value::Null, token)
            .await
            .0,
        401
    );
}

#[tokio::test]
async fn obs_shortcuts_and_saved_panels_require_a_matching_grant_and_active_plugin() {
    let dir = tempfile::tempdir().unwrap();
    let shared = Desk::load(dir.path().join("desk.json"), vec![LAN.parse().unwrap()]).unwrap();
    let call = |addr, method, route, body, token| send(&shared, addr, method, route, body, token);
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let client = Arc::new(obs::Client::new(
        Some(listener.local_addr().unwrap().port()),
        None,
    ));
    shared.lock().await.obs = client.clone();
    let read = json!({"obs":["read"]});
    for invalid in [
        json!({"obs":["owner"]}),
        json!({"fake":["read"]}),
        json!({"obs":true}),
    ] {
        assert_eq!(
            call(LOCAL, "POST", "invite", json!({"grants":invalid}), "")
                .await
                .0,
            400
        );
    }
    let (_, invite) = call(LOCAL, "POST", "invite", json!({"grants":read}), "").await;
    let code = invite["urls"][0]
        .as_str()
        .unwrap()
        .rsplit_once('=')
        .unwrap()
        .1;
    let (_, paired) = call(LAN, "POST", "pair", json!({"code":code}), "").await;
    let token = paired["token"].as_str().unwrap();
    let (_, desk) = call(LAN, "GET", "desk", Value::Null, token).await;
    assert_eq!(desk["panelShortcuts"], json!(["obs"]));
    assert_eq!(desk["unavailablePanels"], json!([]));
    let descriptor = json!({"plugin":"obs"});
    assert_eq!(
        call(LAN, "POST", "panel", descriptor.clone(), token)
            .await
            .1,
        json!({"source":"obs","precompiled":true})
    );
    assert!(
        call(LAN, "POST", "panel", json!({"plugin":"sonora"}), token)
            .await
            .1["source"]
            .is_string()
    );
    let mut body = json!({"revision":0,"id":"@panel:obs","plugin":"obs","command":"obs.control","args":{"op":"events"}});
    assert_eq!(
        call(LAN, "POST", "plugin", body.clone(), token).await.0,
        200
    );
    body["id"] = json!("@panel:sonora");
    assert_eq!(
        call(LAN, "POST", "plugin", body.clone(), token).await.0,
        403
    );
    body["id"] = json!("sonora");
    assert_eq!(
        call(LAN, "POST", "plugin", body.clone(), token).await.0,
        400
    );

    // A persisted page can be opened from the same phone, but is never a grant.
    let board = json!({"title":"Desk","pads":[{"id":"page","action":"obs","color":"#112233","label":"Controls"}]});
    let (status, saved) = call(
        LOCAL,
        "PUT",
        "desk",
        json!({"revision":0,"board":board}),
        "",
    )
    .await;
    assert_eq!(status, 200);
    body["revision"] = saved["revision"].clone();
    body["id"] = json!("page");
    assert_eq!(
        call(LAN, "POST", "plugin", body.clone(), token).await.0,
        200
    );
    let mut denied = body.clone();
    for operation in [
        "GetStreamServiceSettings",
        "CallVendorRequest",
        "StartRecord",
    ] {
        denied["args"] = json!({"op":"call","operation":operation});
        assert_eq!(
            call(LAN, "POST", "plugin", denied.clone(), token).await.0,
            403
        );
    }
    let (_, devices) = call(LOCAL, "GET", "devices", Value::Null, "").await;
    assert_eq!(devices["devices"][0]["grants"], read);
    let device = &devices["devices"][0]["id"];
    let grant =
        |version, scopes: Value| json!({"id":device,"version":version,"grants":{"obs":scopes}});
    assert_eq!(
        call(LAN, "POST", "devices", grant(0, json!(["stream"])), token)
            .await
            .0,
        403
    );
    assert_eq!(
        call(LOCAL, "POST", "devices", grant(0, json!(["owner"])), "")
            .await
            .0,
        400
    );
    assert_eq!(
        call(LOCAL, "POST", "devices", grant(0, json!([])), "")
            .await
            .0,
        200
    );
    assert_eq!(
        call(LAN, "POST", "plugin", body.clone(), token).await.0,
        403
    );
    assert_eq!(
        call(LAN, "POST", "panel", descriptor.clone(), token)
            .await
            .0,
        403
    );
    let (_, revoked) = call(LAN, "GET", "desk", Value::Null, token).await;
    assert_eq!(revoked["panelShortcuts"], json!([]));
    assert_eq!(revoked["unavailablePanels"], json!(["obs"]));

    // Remove the page before disabling, as required for all saved plugins.
    let disable = json!({"op":"disable","id":"obs","version":saved["catalogVersion"]});
    assert_eq!(
        call(LOCAL, "POST", "manage", disable.clone(), "").await.0,
        400
    );
    assert!(client.active());
    let empty = json!({"revision":1,"board":{"title":"Desk","pads":[]}});
    assert_eq!(call(LOCAL, "PUT", "desk", empty, "").await.0, 200);
    assert_eq!(
        call(LOCAL, "POST", "devices", grant(1, json!(["read"])), "")
            .await
            .0,
        200
    );
    let (_, ticket) = call(LOCAL, "POST", "invite", json!({"grants":read}), "").await;
    let pending = ticket["urls"][0]
        .as_str()
        .unwrap()
        .rsplit_once('=')
        .unwrap()
        .1;
    let (status, disabled) = call(LOCAL, "POST", "manage", disable, "").await;
    assert_eq!(status, 200);
    assert_eq!(disabled["panelShortcuts"], json!([]));
    assert!(!client.active());
    assert_eq!(
        call(LOCAL, "POST", "devices", grant(3, json!(["read"])), "")
            .await
            .0,
        403
    );
    body["id"] = json!("@panel:obs");
    body["revision"] = disabled["revision"].clone();
    assert_eq!(call(LOCAL, "POST", "plugin", body, "").await.0, 403);
    assert_eq!(call(LOCAL, "POST", "panel", descriptor, "").await.0, 403);
    assert_eq!(
        call(LOCAL, "POST", "obs", json!({"op":"inventory"}), "")
            .await
            .0,
        403
    );
    let enable = json!({"op":"enable","id":"obs","version":disabled["catalogVersion"]});
    assert_eq!(call(LOCAL, "POST", "manage", enable, "").await.0, 200);
    assert!(shared.lock().await.obs.active());
    assert!(!client.active());
    assert_eq!(
        call(LAN, "POST", "pair", json!({"code":pending}), "")
            .await
            .0,
        403
    );
    assert_eq!(
        call(LAN, "POST", "obs", json!({"op":"events"}), token)
            .await
            .0,
        403
    );
    let (_, restored) = call(LAN, "GET", "desk", Value::Null, token).await;
    assert_eq!(restored["pluginGrantVersion"], 3);
    assert_eq!(restored["unavailablePanels"], json!(["obs"]));
    assert_eq!(
        call(LOCAL, "POST", "obs", json!({"op":"events"}), "")
            .await
            .0,
        200
    );
    assert!(
        tokio::time::timeout(Duration::from_millis(50), listener.accept())
            .await
            .is_err()
    );
}

#[tokio::test]
async fn channel_tickets_are_scoped_single_use_and_revocable() {
    let dir = tempfile::tempdir().unwrap();
    let shared = Desk::load(dir.path().join("desk.json"), vec![LAN.parse().unwrap()]).unwrap();
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    shared.lock().await.obs = Arc::new(obs::Client::new(
        Some(listener.local_addr().unwrap().port()),
        None,
    ));
    let post = |addr, route, body, token| send(&shared, addr, "POST", route, body, token);
    let events = json!({"revision":0,"id":"@panel:obs","plugin":"obs","feed":"events","after":0});
    let program =
        json!({"revision":0,"id":"@panel:obs","plugin":"obs","feed":"program","collectionEpoch":0});
    assert_eq!(post(LAN, "channel", events.clone(), "").await.0, 401);
    let mut rtc = program.clone();
    rtc["transport"] = json!("rtc");
    assert_eq!(post(LAN, "channel", rtc.clone(), "").await.0, 401);
    assert_eq!(post(LOCAL, "channel", rtc.clone(), "").await.0, 403);
    assert_eq!(post(LOCAL, "channel", program.clone(), "").await.0, 403);
    for (field, value) in [
        ("revision", json!(2)),
        ("id", json!("@panel:sonora")),
        ("plugin", json!("unknown")),
        ("feed", json!("rpc")),
    ] {
        let mut invalid = events.clone();
        invalid[field] = value;
        assert_eq!(post(LOCAL, "channel", invalid, "").await.0, 403);
    }
    let (_, invite) = post(LOCAL, "invite", json!({"grants":{"obs":["read"]}}), "").await;
    let code = invite["urls"][0]
        .as_str()
        .unwrap()
        .rsplit_once('=')
        .unwrap()
        .1;
    let (_, paired) = post(LAN, "pair", json!({"code":code}), "").await;
    let token = paired["token"].as_str().unwrap();
    assert_eq!(post(LAN, "channel", program, token).await.0, 403);
    assert_eq!(post(LAN, "channel", rtc, token).await.0, 403);
    let issue = async || {
        let (status, result) = post(LAN, "channel", events.clone(), token).await;
        assert_eq!(status, 200);
        result["ticket"].as_str().unwrap().to_owned()
    };
    let upgrade = async |key: &str, origin: &str| {
        let request = Request::builder()
            .uri("/channel")
            .header("host", LAN)
            .header("origin", format!("http://{origin}"))
            .header("connection", "Upgrade")
            .header("upgrade", "websocket")
            .header("sec-websocket-version", "13")
            .header("sec-websocket-key", "dGhlIHNhbXBsZSBub25jZQ==")
            .header("sec-websocket-protocol", format!("desk.v1, ticket.{key}"))
            .body(Body::empty())
            .unwrap();
        let response = crate::router(Endpoint::new(shared.clone(), LAN.parse().unwrap()))
            .oneshot(request)
            .await
            .unwrap();
        if response.status() == 101 {
            assert_eq!(response.headers()["sec-websocket-protocol"], "desk.v1");
        }
        response.status().as_u16()
    };
    let key = issue().await;
    assert_eq!(upgrade(&key, LOCAL).await, 403);
    assert_eq!(upgrade(&key, LAN).await, 101);
    assert_eq!(upgrade(&key, LAN).await, 403);
    let key = issue().await;
    shared
        .lock()
        .await
        .obs_grants
        .get_mut(token)
        .unwrap()
        .replace_scopes(Arc::from([]));
    assert_eq!(upgrade(&key, LAN).await, 403);
    assert_eq!(post(LAN, "channel", events, token).await.0, 403);
}
