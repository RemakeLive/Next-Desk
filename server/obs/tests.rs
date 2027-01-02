use super::*;
use tokio::net::TcpListener;
use tokio_tungstenite::accept_async;

fn sample(field: &schema::Field) -> Value {
    match field.kind.as_str() {
        "String" => json!("Synthetic"),
        "Number" if field.integer => json!(field.min.unwrap_or(0.0) as i64),
        "Number" => json!(field.min.unwrap_or(0.0)),
        "Boolean" => json!(true),
        "Object" => json!({}),
        "Array<String>" => json!(["Synthetic"]),
        "Array<Object>" => json!([{}]),
        "Any" => json!(null),
        kind => panic!("Unhandled field type {kind}"),
    }
}

fn request_args(operation: &Request) -> Value {
    let mut args = empty();
    for field in &operation.input {
        if !field.name.contains('.') {
            args[&field.name] = sample(field);
        }
    }
    if operation.name == "SetInputVolume" {
        args.as_object_mut().unwrap().remove("inputVolumeDb");
    }
    if operation.name == "GetSourceScreenshot" {
        args["imageFormat"] = json!("jpeg");
        args["imageWidth"] = json!(640);
        args["imageHeight"] = json!(360);
    }
    args
}

#[test]
fn every_request_has_an_enforced_classification_and_schema() {
    assert_eq!(INVENTORY.requests.len(), 151);
    assert_eq!(
        INVENTORY.requests.iter().filter(|r| r.deprecated).count(),
        2
    );
    let names: HashSet<_> = INVENTORY.requests.iter().map(|r| &r.name).collect();
    assert_eq!(names.len(), 151);
    for operation in &INVENTORY.requests {
        let mut args = request_args(operation);
        if operation.scope == "blocked" {
            assert!(matches!(
                operation.validate(&mut args),
                Err(Error::Restricted)
            ));
            continue;
        }
        assert!(operation.scope == "owner" || INVENTORY.scopes.contains(&operation.scope));
        operation
            .validate(&mut args)
            .unwrap_or_else(|e| panic!("{}: {e:?}", operation.name));
        args["unknownField"] = json!(true);
        assert!(matches!(
            operation.validate(&mut args),
            Err(Error::Invalid(_))
        ));
    }
}

#[test]
fn every_event_is_classified_and_projects_the_pinned_payload() {
    let mut state = State::default();
    assert_eq!(INVENTORY.events.len(), 60);
    let mut seen = HashSet::new();
    for event in &INVENTORY.events {
        assert!(seen.insert(&event.name));
        assert!(INVENTORY.event_bits.contains_key(&event.subscription));
        let before = state.sequence;
        let mut payload = json!({"inventedField":"private"});
        for field in &event.output {
            if !field.name.contains('.') {
                payload[&field.name] = sample(field);
            }
        }
        state.record(json!({"eventType":event.name,"eventData":payload}));
        assert_eq!(state.sequence > before, event.scope != "blocked");
        if event.scope != "blocked" {
            let projected = if event.name == "InputVolumeMeters" {
                &state.meters.as_ref().unwrap().1
            } else {
                &state.events.back().unwrap().2
            };
            assert!(projected.get("inventedField").is_none());
            assert!(
                projected
                    .as_object()
                    .unwrap()
                    .keys()
                    .all(|key| event.output.iter().any(|f| &f.name == key))
            );
        }
    }
    assert_eq!(schema::subscriptions("5.0.0") & (1 << 11), 0);
    assert_ne!(schema::subscriptions("5.7.0") & (1 << 11), 0);
    assert_eq!(schema::subscriptions("5.7.0") & (1 << 9), 0);
}

#[test]
fn prevents_unbounded_arguments_unsafe_outputs_and_invalid_adapters() {
    let owner = Access::Owner;
    let call = |operation: &str, args| {
        check(
            &owner,
            Call {
                operation: operation.into(),
                args,
            },
        )
    };
    assert!(call("CallVendorRequest", empty()).is_err());
    assert!(call("GetStreamServiceSettings", empty()).is_err());
    assert!(call("SetRecordDirectory", json!({"recordDirectory":"/var"})).is_err());
    assert!(
        call(
            "GetSourceScreenshot",
            json!({"sourceName":"Scene","imageFormat":"svg"})
        )
        .is_err()
    );
    assert!(
        call(
            "GetSourceScreenshot",
            json!({"sourceName":"Scene","imageFormat":"png","imageWidth":1024})
        )
        .is_err()
    );
    assert!(
        call(
            "SetInputVolume",
            json!({"inputName":"Audio","inputVolumeDb":-3.5})
        )
        .is_ok()
    );
    assert!(
        call(
            "SetInputVolume",
            json!({"inputName":"Audio","inputVolumeDb":-3.5,"inputVolumeMul":1})
        )
        .is_err()
    );
    assert!(
        call(
            "SetSceneItemIndex",
            json!({"sceneName":"Scene","sceneItemId":5.2,"sceneItemIndex":0})
        )
        .is_err()
    );
    assert!(
        call(
            "SetInputSettings",
            json!({"inputName":"Input","inputSettings":{"__proto__":{}}})
        )
        .is_err()
    );
    assert!(
        call(
            "SetInputSettings",
            json!({"inputName":"Input","inputSettings":{},"overlay":false})
        )
        .is_err()
    );
    let patch = call(
        "SetInputSettings",
        json!({"inputName":"Input","inputSettings":{"name":"Test"}}),
    )
    .unwrap();
    assert_eq!(patch.args["overlay"], true);
    let mut target = call(
        "SetCurrentProgramScene",
        json!({"sceneName":"Scene","sceneUuid":"uuid"}),
    )
    .unwrap();
    target.request.adapt(&mut target.args, "5.0.1").unwrap();
    assert_eq!(target.args, json!({"sceneName":"Scene"}));
    let mut missing = call("SetCurrentProgramScene", json!({"sceneUuid":"uuid"})).unwrap();
    assert!(matches!(
        missing.request.adapt(&mut missing.args, "5.0.1"),
        Err(Error::Unavailable)
    ));

    let read = schema::request("GetInputSettings").unwrap();
    let data = schema::project(
        &read.output,
        json!({
            "inputKind":"synthetic",
            "inputSettings":{"password":"private","local_file":"/etc/private","server":"internal",
                "text":"kept", "loose":["https://private.invalid","C:\\Private\\file","C:/Private/file"]},
            "unrecognized": "private",
        }),
        false,
    );
    assert_eq!(
        data,
        json!({"inputKind":"synthetic","inputSettings":{"text":"kept","loose":[null,null,null]}})
    );
    let (_sender, revoked) = watch::channel(false);
    let paired = Access::Paired {
        scopes: Arc::from(["read".into()]),
        expires: Instant::now() + DEADLINE,
        revoked,
    };
    let transition = schema::request("GetCurrentSceneTransition").unwrap();
    let response = json!({"requestType":transition.name,"requestStatus":{"result":true},
        "responseData":{"transitionDuration":300,"transitionSettings":{"opaque":"private"}}});
    assert_eq!(
        validated_reply(transition, &response, &paired).unwrap(),
        json!({"transitionDuration":300})
    );
    let mut state = State::default();
    state.record(json!({"eventType":"InputCreated","eventData":{
        "inputName":"A: Camera",
        "inputSettings":{"text":"private source text"},
        "defaultInputSettings":{"text":"private default text"}
    }}));
    assert_eq!(state.poll(&paired, 0)["events"], json!([]));
    let owner_events = state.poll(&Access::Owner, 0)["events"].to_string();
    assert!(owner_events.contains("A: Camera"));
    assert!(owner_events.contains("private source text"));
    assert!(owner_events.contains("private default text"));
}

pub(crate) type Fake = WebSocketStream<TcpStream>;

#[test]
fn pairing_offers_only_the_scope_ids_enforced_by_the_host() {
    let manifest: Value =
        serde_json::from_str(include_str!("../../plugins/obs/manifest.json")).unwrap();
    let scopes = manifest["deviceScopes"].as_array().unwrap();
    let ids: Vec<_> = scopes.iter().map(|s| s["id"].as_str().unwrap()).collect();
    assert_eq!(ids, INVENTORY.scopes);
    assert!(
        scopes
            .iter()
            .any(|s| s["id"] == "stream" && s["dangerous"] == true)
    );
}

async fn push(socket: &mut Fake, op: u8, data: Value) {
    socket
        .send(Message::text(json!({"op":op,"d":data}).to_string()))
        .await
        .unwrap();
}

pub(crate) async fn pull(socket: &mut Fake) -> (u64, Value) {
    envelope(socket.next().await).unwrap()
}

async fn handshake(listener: &TcpListener) -> Fake {
    handshake_with(
        listener,
        &[
            "GetVersion",
            "GetStats",
            "GetSceneList",
            "SetCurrentProgramScene",
            "GetSourceScreenshot",
        ],
    )
    .await
}

pub(crate) async fn handshake_with(listener: &TcpListener, operations: &[&str]) -> Fake {
    let mut socket = identify_fixture(listener).await;
    answer_capabilities(&mut socket, operations).await;
    socket
}

async fn identify_fixture(listener: &TcpListener) -> Fake {
    let (stream, _) = listener.accept().await.unwrap();
    let mut socket = accept_async(stream).await.unwrap();
    push(
        &mut socket,
        0,
        json!({"obsWebSocketVersion":"5.8.0", "rpcVersion":1,
        "authentication":{"salt":"salt","challenge":"challenge"}}),
    )
    .await;
    let (op, identify) = pull(&mut socket).await;
    assert_eq!(op, 1);
    assert_eq!(identify["rpcVersion"], 1);
    assert_ne!(
        identify["eventSubscriptions"].as_u64().unwrap() & (1 << 1),
        0
    );
    assert_eq!(
        identify["authentication"],
        "99aB3D6Mc8GejkK5DrCl3q5S2LBRLFWUF0d3eWMrxLc="
    );
    push(&mut socket, 2, json!({"negotiatedRpcVersion":1})).await;
    socket
}

async fn answer_capabilities(socket: &mut Fake, operations: &[&str]) {
    let (op, version) = pull(socket).await;
    assert_eq!(op, 6);
    assert_eq!(version["requestType"], "GetVersion");
    answer(
        socket,
        &version,
        json!({
            "obsWebSocketVersion":"5.8.0","obsVersion":"32-test","rpcVersion":1,
            "availableRequests":operations,
            "supportedImageFormats":["png","jpeg"]
        }),
    )
    .await;
}

pub(crate) async fn answer(socket: &mut Fake, request: &Value, data: Value) {
    push(
        socket,
        7,
        json!({"requestId":request["requestId"],"requestType":request["requestType"],
        "requestStatus":{"result":true,"code":100},"responseData":data}),
    )
    .await;
}

#[tokio::test]
async fn uses_one_authenticated_session_for_calls_events_and_batches() {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let port = listener.local_addr().unwrap().port();
    let fake = tokio::spawn(async move {
        let mut socket = handshake_with(
            &listener,
            &["GetStreamStatus", "SetCurrentProgramScene", "GetSceneList"],
        )
        .await;
        let (op, one) = pull(&mut socket).await;
        assert_eq!(op, 6);
        assert_eq!(one["requestType"], "GetStreamStatus");
        push(
            &mut socket,
            5,
            json!({"eventType":"CurrentProgramSceneChanged","eventData":{"sceneName":"Synthetic"}}),
        )
        .await;
        push(
            &mut socket,
            7,
            json!({"requestId":"not-our-request","requestType":"GetStreamStatus",
            "requestStatus":{"result":true},"responseData":{"outputActive":true}}),
        )
        .await;
        answer(&mut socket, &one, json!({"outputActive":false})).await;
        let (op, batch) = pull(&mut socket).await;
        assert_eq!(op, 8);
        assert_ne!(one["requestId"], batch["requestId"]);
        assert_eq!(batch["haltOnFailure"], true);
        assert_eq!(batch["executionType"], 0);
        assert_eq!(batch["requests"].as_array().unwrap().len(), 2);
        push(&mut socket, 9, json!({"requestId":batch["requestId"],"results":[
            {"requestType":"SetCurrentProgramScene","requestStatus":{"result":false,"code":600,"comment":"path /private"}}
        ]})).await;
        socket.close(None).await.unwrap();
    });
    let client = Client::new(Some(port), Some("example".into()));
    let inventory = client
        .command(Access::Owner, Command::Inventory)
        .await
        .unwrap();
    assert_eq!(inventory["connected"], true);
    let (_held, revoked) = watch::channel(false);
    let reader = Access::Paired {
        scopes: Arc::from(["read".into()]),
        expires: Instant::now() + DEADLINE,
        revoked,
    };
    let result = client
        .command(
            reader.clone(),
            Command::Call {
                collection_epoch: None,
                operation: "GetStreamStatus".into(),
                args: empty(),
            },
        )
        .await
        .unwrap();
    assert_eq!(result["data"]["outputActive"], false);
    let events = client
        .command(
            reader,
            Command::Events {
                after: 0,
                wait_ms: 0,
            },
        )
        .await
        .unwrap();
    assert_eq!(events["events"][0]["data"]["sceneName"], "Synthetic");
    let result = client
        .command(
            Access::Owner,
            Command::Batch {
                collection_epoch: None,
                calls: vec![
                    Call {
                        operation: "SetCurrentProgramScene".into(),
                        args: json!({"sceneName":"Missing"}),
                    },
                    Call {
                        operation: "GetSceneList".into(),
                        args: empty(),
                    },
                ],
            },
        )
        .await
        .unwrap();
    assert_eq!(result["results"][0]["obsCode"], 600);
    assert!(result.get("comment").is_none());
    assert_eq!(result["results"][1]["skipped"], true);
    fake.await.unwrap();
}

#[tokio::test]
async fn uncertain_write_is_not_replayed_when_a_read_reconnects() {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let port = listener.local_addr().unwrap().port();
    let fixture = tokio::spawn(async move {
        let mut socket = handshake(&listener).await;
        let (_, mutation) = pull(&mut socket).await;
        assert_eq!(mutation["requestType"], "SetCurrentProgramScene");
        socket.close(None).await.unwrap();
        let mut socket = handshake(&listener).await;
        let (_, query) = pull(&mut socket).await;
        assert_eq!(query["requestType"], "GetSceneList");
        assert_ne!(mutation["requestId"], query["requestId"]);
        answer(
            &mut socket,
            &query,
            json!({"scenes":[{"sceneName":"Synthetic"}]}),
        )
        .await;
    });
    let client = Client::new(Some(port), Some("example".into()));
    let error = client
        .command(
            Access::Owner,
            Command::Call {
                collection_epoch: None,
                operation: "SetCurrentProgramScene".into(),
                args: json!({"sceneName":"Synthetic"}),
            },
        )
        .await
        .unwrap_err();
    assert!(matches!(error, Error::Uncertain));
    let read = client
        .command(
            Access::Owner,
            Command::Call {
                collection_epoch: None,
                operation: "GetSceneList".into(),
                args: empty(),
            },
        )
        .await
        .unwrap();
    assert_eq!(read["data"]["scenes"][0]["sceneName"], "Synthetic");
    fixture.await.unwrap();
}

#[tokio::test]
async fn revoked_grant_cannot_dispatch_and_batch_is_checked_up_front() {
    let (revoke, grant) = watch::channel(false);
    let access = Access::Paired {
        scopes: Arc::from(["read".into()]),
        expires: Instant::now() + DEADLINE,
        revoked: grant,
    };
    let client = Client::new(None, None);
    assert!(matches!(
        client
            .command(
                access.clone(),
                Command::Batch {
                    collection_epoch: None,
                    calls: vec![
                        Call {
                            operation: "GetSceneList".into(),
                            args: empty()
                        },
                        Call {
                            operation: "SetCurrentProgramScene".into(),
                            args: json!({"sceneName":"Synthetic"})
                        },
                    ]
                }
            )
            .await,
        Err(Error::Restricted)
    ));
    assert!(matches!(
        client
            .command(
                access.clone(),
                Command::Batch {
                    collection_epoch: None,
                    calls: (0..17)
                        .map(|_| Call {
                            operation: "GetSceneList".into(),
                            args: empty(),
                        })
                        .collect()
                }
            )
            .await,
        Err(Error::Invalid(_))
    ));
    drop(revoke);
    assert!(!access.permits("read"));
    assert!(matches!(
        client
            .command(
                access,
                Command::Events {
                    after: 0,
                    wait_ms: 0
                }
            )
            .await,
        Err(Error::Restricted)
    ));
}

#[tokio::test]
async fn revocation_cancels_inflight_reply_and_skips_queued_write() {
    cancel_pending_writes(false).await;
}

#[tokio::test]
async fn disabling_the_plugin_cancels_owner_and_queued_writes() {
    cancel_pending_writes(true).await;
}

async fn cancel_pending_writes(disable_plugin: bool) {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let port = listener.local_addr().unwrap().port();
    let (observed, write_started) = oneshot::channel();
    let fixture = tokio::spawn(async move {
        let mut socket = handshake(&listener).await;
        let (_, rpc) = pull(&mut socket).await;
        assert_eq!(rpc["requestType"], "SetCurrentProgramScene");
        observed.send(()).unwrap();
        let next = socket.next().await;
        assert!(!matches!(next, Some(Ok(Message::Text(_)))));
        assert!(
            tokio::time::timeout(Duration::from_millis(250), listener.accept())
                .await
                .is_err()
        );
    });
    let (revoke, grant) = watch::channel(false);
    let access = if disable_plugin {
        Access::Owner
    } else {
        Access::Paired {
            scopes: Arc::from(["scenes".into()]),
            expires: Instant::now() + DEADLINE,
            revoked: grant,
        }
    };
    let client = Arc::new(Client::new(Some(port), Some("example".into())));
    let send = |client: Arc<Client>, access, name| {
        tokio::spawn(async move {
            client
                .command(
                    access,
                    Command::Call {
                        collection_epoch: None,
                        operation: "SetCurrentProgramScene".into(),
                        args: json!({"sceneName":name}),
                    },
                )
                .await
        })
    };
    let active = send(client.clone(), access.clone(), "First");
    write_started.await.unwrap();
    let queued = send(client.clone(), access, "Must not dispatch");
    tokio::task::yield_now().await;
    if disable_plugin {
        client.disable();
    } else {
        revoke.send(true).unwrap();
    }
    assert!(matches!(active.await.unwrap(), Err(Error::RevokedWrite)));
    assert!(matches!(queued.await.unwrap(), Err(Error::Restricted)));
    fixture.await.unwrap();
}

#[tokio::test]
async fn every_available_operation_dispatches_in_order_against_a_synthetic_peer() {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let port = listener.local_addr().unwrap().port();
    let names: Vec<_> = INVENTORY
        .requests
        .iter()
        .filter(|r| r.scope != "blocked")
        .map(|r| r.name.as_str())
        .collect();
    let expected = names.clone();
    let fixture = tokio::spawn(async move {
        let mut socket = handshake_with(&listener, &expected).await;
        for chunk in expected.chunks(MAX_BATCH) {
            let (op, request) = pull(&mut socket).await;
            assert_eq!(op, 8);
            let transmitted = request["requests"].as_array().unwrap();
            assert_eq!(transmitted.len(), chunk.len());
            let rows: Vec<_> = chunk.iter().zip(transmitted).map(|(name, call)| {
                assert_eq!(call["requestType"], *name);
                let spec = schema::request(name).unwrap();
                let mut data = empty();
                for field in &spec.output {
                    if !field.name.contains('.') { data[&field.name] = sample(field); }
                }
                if *name == "GetSourceScreenshot" {
                    data["imageData"] = json!("data:image/jpeg;base64,AAAA");
                }
                json!({"requestType":name,"requestStatus":{"result":true,"code":100},"responseData":data})
            }).collect();
            push(
                &mut socket,
                9,
                json!({"requestId":request["requestId"],"results":rows}),
            )
            .await;
        }
    });
    let client = Client::new(Some(port), Some("example".into()));
    for chunk in names.chunks(MAX_BATCH) {
        let calls = chunk
            .iter()
            .map(|name| Call {
                operation: (*name).into(),
                args: request_args(schema::request(name).unwrap()),
            })
            .collect();
        let reply = client
            .command(
                Access::Owner,
                Command::Batch {
                    collection_epoch: None,
                    calls,
                },
            )
            .await
            .unwrap();
        let rows = reply["results"].as_array().unwrap();
        assert_eq!(rows.len(), chunk.len());
        for (row, name) in rows.iter().zip(chunk) {
            assert_eq!(row["operation"], *name);
            assert_eq!(row["ok"], true, "{name}");
        }
    }
    fixture.await.unwrap();
}

async fn collection_event(socket: &mut Fake, name: &str) {
    push(
        socket,
        5,
        json!({"eventType":name,"eventData":{"sceneCollectionName":"Synthetic"}}),
    )
    .await;
}

async fn wait_for_collection(client: &Client, epoch: u64) {
    tokio::time::timeout(Duration::from_secs(3), async {
        loop {
            if client.state.lock().unwrap().collection_epoch == epoch {
                break;
            }
            tokio::task::yield_now().await;
        }
    })
    .await
    .unwrap();
}

#[tokio::test]
async fn pauses_dispatch_and_refreshes_capabilities_after_collection_change() {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let port = listener.local_addr().unwrap().port();
    let (release, wait) = oneshot::channel();
    let fake = tokio::spawn(async move {
        let mut socket = handshake(&listener).await;
        collection_event(&mut socket, "CurrentSceneCollectionChanging").await;
        tokio::select! {
            msg = socket.next() => panic!("command sent while changing: {msg:?}"),
            _ = wait => {}
        }
        collection_event(&mut socket, "CurrentSceneCollectionChanged").await;
        answer_capabilities(&mut socket, &["GetStats"]).await;
        let (op, call) = pull(&mut socket).await;
        assert_eq!(op, 6);
        assert_eq!(call["requestType"], "GetStats");
        answer(&mut socket, &call, json!({"activeFps":60})).await;
    });
    let client = Client::new(Some(port), Some("example".into()));
    client
        .command(Access::Owner, Command::Inventory)
        .await
        .unwrap();
    wait_for_collection(&client, 1).await;
    let paused = client
        .command(Access::Owner, Command::Inventory)
        .await
        .unwrap();
    assert_eq!(paused["transitioning"], true);
    for op in ["GetStats", "SetCurrentProgramScene"] {
        let args = if op.starts_with("Get") {
            empty()
        } else {
            json!({"sceneName":"Synthetic"})
        };
        assert!(matches!(
            client
                .command(
                    Access::Owner,
                    Command::Call {
                        collection_epoch: None,
                        operation: op.into(),
                        args
                    }
                )
                .await,
            Err(Error::Transitioning)
        ));
    }
    assert!(matches!(
        client
            .command(
                Access::Owner,
                Command::Batch {
                    collection_epoch: None,
                    calls: vec![Call {
                        operation: "GetStats".into(),
                        args: empty(),
                    }]
                }
            )
            .await,
        Err(Error::Transitioning)
    ));
    release.send(()).unwrap();
    wait_for_collection(&client, 2).await;
    let resumed = client
        .command(Access::Owner, Command::Inventory)
        .await
        .unwrap();
    assert_eq!(resumed["transitioning"], false);
    assert!(
        resumed["operations"]
            .as_array()
            .unwrap()
            .iter()
            .any(|r| r["name"] == "GetVersion" && r["available"] == true)
    );
    assert!(matches!(
        client
            .command(
                Access::Owner,
                Command::Call {
                    collection_epoch: None,
                    operation: "GetSceneList".into(),
                    args: empty()
                }
            )
            .await,
        Err(Error::Unavailable)
    ));
    let reply = client
        .command(
            Access::Owner,
            Command::Call {
                collection_epoch: None,
                operation: "GetStats".into(),
                args: empty(),
            },
        )
        .await
        .unwrap();
    assert_eq!(reply["data"]["activeFps"], 60);
    fake.await.unwrap();
}

#[tokio::test]
async fn reconnect_during_collection_change_uses_only_identify_and_never_replays_write() {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let port = listener.local_addr().unwrap().port();
    let (release, wait) = oneshot::channel();
    let fake = tokio::spawn(async move {
        let mut socket = handshake(&listener).await;
        let (_, write) = pull(&mut socket).await;
        assert_eq!(write["requestType"], "SetCurrentProgramScene");
        collection_event(&mut socket, "CurrentSceneCollectionChanging").await;
        socket.close(None).await.unwrap();
        let mut socket = identify_fixture(&listener).await;
        tokio::select! {
            msg = socket.next() => panic!("RPC sent before collection settled: {msg:?}"),
            _ = wait => {}
        }
        collection_event(&mut socket, "CurrentSceneCollectionChanged").await;
        answer_capabilities(&mut socket, &["GetStats"]).await;
        let (_, read) = pull(&mut socket).await;
        assert_eq!(read["requestType"], "GetStats");
        answer(&mut socket, &read, json!({"activeFps":60})).await;
    });
    let client = Client::new(Some(port), Some("example".into()));
    let write = client
        .command(
            Access::Owner,
            Command::Call {
                collection_epoch: None,
                operation: "SetCurrentProgramScene".into(),
                args: json!({"sceneName":"Synthetic"}),
            },
        )
        .await;
    assert!(matches!(write, Err(Error::Uncertain)));
    let resumed_transport = client
        .command(Access::Owner, Command::Inventory)
        .await
        .unwrap();
    assert_eq!(resumed_transport["connected"], true);
    assert_eq!(resumed_transport["transitioning"], true);
    release.send(()).unwrap();
    // Changing, the dropped connection and Changed each invalidate the epoch.
    wait_for_collection(&client, 3).await;
    let reply = client
        .command(
            Access::Owner,
            Command::Call {
                collection_epoch: None,
                operation: "GetStats".into(),
                args: empty(),
            },
        )
        .await
        .unwrap();
    assert_eq!(reply["data"]["activeFps"], 60);
    fake.await.unwrap();
}

#[tokio::test]
async fn dropped_session_invalidates_queued_item_writes_even_when_ids_are_reused() {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let port = listener.local_addr().unwrap().port();
    let (received, in_flight) = oneshot::channel();
    let (drop_socket, release) = oneshot::channel();
    let fixture = tokio::spawn(async move {
        async fn items(socket: &mut Fake, source: &str) {
            let (_, list) = pull(socket).await;
            assert_eq!(list["requestType"], "GetSceneItemList");
            assert_eq!(list["requestData"]["sceneName"], "Studio");
            answer(
                socket,
                &list,
                json!({"sceneItems":[{"sceneItemId":7,"sourceName":source}]}),
            )
            .await;
        }
        let requests = ["GetStats", "GetSceneItemList", "SetSceneItemEnabled"];
        let mut socket = handshake_with(&listener, &requests).await;
        items(&mut socket, "Original").await;
        let (_, read) = pull(&mut socket).await;
        assert_eq!(read["requestType"], "GetStats");
        received.send(()).unwrap();
        release.await.unwrap();
        socket.close(None).await.unwrap();
        let mut socket = handshake_with(&listener, &requests).await;
        items(&mut socket, "Replacement").await;
    });
    let client = Client::new(Some(port), Some("example".into()));
    let send = |v| client.command(Access::Owner, serde_json::from_value(v).unwrap());
    let list = json!({"op":"call","operation":"GetSceneItemList","args":{"sceneName":"Studio"}});
    let first = send(list.clone()).await.unwrap();
    assert_eq!(first["data"]["sceneItems"][0]["sourceName"], "Original");
    let epoch = client.state.lock().unwrap().collection_epoch;
    let mut read = std::pin::pin!(send(json!({"op":"call","operation":"GetStats"})));
    assert!(futures_util::poll!(&mut read).is_pending());
    in_flight.await.unwrap();
    // Poll both futures into the worker queue while the first socket is still open.
    let edit = json!({"operation":"SetSceneItemEnabled","args":{"sceneName":"Studio","sceneItemId":7,"sceneItemEnabled":false}});
    let mut call = edit.clone();
    call["op"] = json!("call");
    let batch = json!({"op":"batch","calls":[edit]});
    let mut stale = std::pin::pin!(send(call.clone()));
    let mut stale_batch = std::pin::pin!(send(batch.clone()));
    assert!(futures_util::poll!(&mut stale).is_pending());
    assert!(futures_util::poll!(&mut stale_batch).is_pending());
    drop_socket.send(()).unwrap();
    assert!(matches!(read.await, Err(Error::Offline)));
    assert!(matches!(stale.await, Err(Error::StaleCollection)));
    assert!(matches!(stale_batch.await, Err(Error::StaleCollection)));
    let next = send(json!({"op":"inventory"})).await.unwrap();
    assert_eq!(next["collectionEpoch"], epoch + 1);
    // A stale screen may submit after the worker has already reconnected.
    for mut staged in [call, batch] {
        staged["collectionEpoch"] = json!(epoch);
        assert!(matches!(send(staged).await, Err(Error::StaleCollection)));
    }
    let second = send(list).await.unwrap();
    assert_eq!(second["data"]["sceneItems"][0]["sourceName"], "Replacement");
    fixture.await.unwrap();
}

#[tokio::test]
async fn subscription_coalesces_meters_and_wakes_on_change_or_revocation() {
    let client = Client::new(None, None);
    client.state.lock().unwrap().connected = true;
    let subscribe = |after| Command::Events {
        after,
        wait_ms: 3000,
    };
    let wait = client.command(Access::Owner, subscribe(0));
    tokio::pin!(wait);
    assert!(futures_util::poll!(&mut wait).is_pending());
    for value in [0.1, 0.9] {
        let mut s = client.state.lock().unwrap();
        s.last_meters = None;
        s.record(json!({"eventType":"InputVolumeMeters","eventData":{"inputs":[{"inputName":"Fixture","inputLevelsMul":[[0,value]]}]}}));
    }
    assert!(futures_util::poll!(&mut wait).is_pending());
    client.state.lock().unwrap().record(json!({"eventType":"InputMuteStateChanged","eventData":{"inputName":"Fixture","inputMuted":true}}));
    let result = tokio::time::timeout(Duration::from_millis(200), wait)
        .await
        .unwrap()
        .unwrap();
    assert_eq!(result["meters"]["inputs"][0]["inputLevelsMul"][0][1], 0.9);
    assert_eq!(result["events"][0]["type"], "InputMuteStateChanged");
    let (revoke, revoked) = watch::channel(false);
    let access = Access::Paired {
        scopes: vec!["read".to_string()].into(),
        expires: Instant::now() + Duration::from_secs(30),
        revoked,
    };
    let denied = client.command(access, subscribe(3));
    tokio::pin!(denied);
    assert!(futures_util::poll!(&mut denied).is_pending());
    revoke.send(true).unwrap();
    assert!(matches!(denied.await, Err(Error::Restricted)));
}
