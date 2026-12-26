// Only use the operations exposed by Serein's StatusNotifierItem. Do not return
// menu labels: the tray can contain account, notification and channel information.
use serde_json::{Value, json};

#[derive(Clone, Copy, PartialEq)]
pub enum Command {
    Status,
    Show,
    Mic,
    Deafen,
}
impl Command {
    pub fn parse(handler: &str) -> Option<Self> {
        Some(match handler {
            "serein.status" => Self::Status,
            "serein.show" => Self::Show,
            "serein.mic" => Self::Mic,
            "serein.deafen" => Self::Deafen,
            _ => return None,
        })
    }
}
pub async fn execute(op: Command) -> Result<Value, &'static str> {
    #[cfg(target_os = "linux")]
    if let Ok(Some(data)) =
        tokio::time::timeout(std::time::Duration::from_secs(3), linux::run(op)).await
    {
        return Ok(data);
    }
    if op == Command::Status {
        Ok(json!({"online":false,"supported":cfg!(target_os="linux")}))
    } else {
        Err("Serein no está disponible en la bandeja.")
    }
}

#[cfg(target_os = "linux")]
mod linux {
    use super::*;
    const ITEM: &str = "org.kde.StatusNotifierItem";
    const MENU: &str = "com.canonical.dbusmenu";
    async fn bus(args: &[&str]) -> Option<Value> {
        let result = tokio::process::Command::new("busctl")
            .args(["--user", "--timeout=1s", "--json=short", "--auto-start=no"])
            .args(args)
            .kill_on_drop(true)
            .output()
            .await
            .ok()?;
        if !result.status.success() {
            return None;
        }
        if result.stdout.is_empty() {
            return Some(Value::Null);
        }
        let mut data: Value = serde_json::from_slice(&result.stdout).ok()?;
        Some(data["data"].take())
    }

    async fn find() -> Option<String> {
        let list = bus(&[
            "get-property",
            "org.kde.StatusNotifierWatcher",
            "/StatusNotifierWatcher",
            "org.kde.StatusNotifierWatcher",
            "RegisteredStatusNotifierItems",
        ])
        .await?;
        for item in list.as_array()?.iter().filter_map(Value::as_str).take(64) {
            let dest = item.split('/').next()?;
            if !dest.starts_with(':') || !dest[1..].bytes().all(|b| b.is_ascii_digit() || b == b'.')
            {
                continue;
            }
            if bus(&["get-property", dest, "/StatusNotifierItem", ITEM, "Id"])
                .await
                .as_ref()
                .and_then(Value::as_str)
                == Some("serein")
            {
                return Some(dest.to_string());
            }
        }
        None
    }
    // Serein groups its two checkmarks and the leave-call item between
    // separators. Require that exact structure and ignore translated labels.
    fn controls(layout: &Value) -> Option<(&Value, &Value, bool)> {
        let rows = layout[1][2].as_array()?;
        let checkmarks = rows
            .iter()
            .filter(|r| r["data"][1]["toggle-type"]["data"] == "checkmark")
            .count();
        if checkmarks != 2 {
            return None;
        }
        for group in rows.windows(5) {
            let [before, mic, deaf, leave, after] = group else {
                continue;
            };
            if before["data"][1]["type"]["data"] != "separator"
                || after["data"][1]["type"]["data"] != "separator"
            {
                continue;
            }
            if [mic, deaf].iter().all(|r| {
                r["data"][1]["toggle-type"]["data"] == "checkmark"
                    && matches!(r["data"][1]["toggle-state"]["data"].as_i64(), Some(0 | 1))
                    && r["data"][1]["enabled"]["data"] != false
                    && r["data"][0].as_u64().is_some_and(|v| v > 0)
            }) {
                return Some((
                    &mic["data"],
                    &deaf["data"],
                    leave["data"][1]["enabled"]["data"] != false,
                ));
            }
        }
        None
    }
    pub(super) async fn run(op: Command) -> Option<Value> {
        let dest = find().await?;
        if op == Command::Show {
            return bus(&[
                "call",
                &dest,
                "/StatusNotifierItem",
                ITEM,
                "Activate",
                "ii",
                "0",
                "0",
            ])
            .await;
        }
        let layout = bus(&[
            "call",
            &dest,
            "/MenuBar",
            MENU,
            "GetLayout",
            "iias",
            "0",
            "1",
            "4",
            "type",
            "toggle-type",
            "toggle-state",
            "enabled",
        ])
        .await?;
        let (mic, deaf, call) = controls(&layout)?;
        let muted = mic[1]["toggle-state"]["data"] == 1;
        let deafened = deaf[1]["toggle-state"]["data"] == 1;
        let target = match op {
            Command::Status => {
                return Some(
                    json!({"online":true,"supported":true,"muted":muted,"deaf":deafened,"call":call}),
                );
            }
            Command::Mic if !deafened => mic,
            Command::Deafen => deaf,
            _ => return None,
        };
        bus(&[
            "call",
            &dest,
            "/MenuBar",
            MENU,
            "Event",
            "isvu",
            &target[0].to_string(),
            "clicked",
            "i",
            "0",
            "0",
        ])
        .await
    }

    #[test]
    fn only_match_the_voice_group() {
        let sep = json!({"data":[1,{"type":{"data":"separator"}},[]]});
        let check = |id| json!({"data":[id,{"toggle-type":{"data":"checkmark"},"toggle-state":{"data":0}},[]]});
        let mut menu = json!([1,[0,{},[sep,check(7),check(8),{"data":[9,{"enabled":{"data":false}},[]]},sep]]]);
        let (mic, deaf, call) = controls(&menu).unwrap();
        assert_eq!(mic[0], 7);
        assert_eq!(deaf[0], 8);
        assert!(!call);
        menu[1][2][4] = check(10);
        assert!(controls(&menu).is_none());
        menu[1][2][4] = sep;
        menu[1][2][1]["data"][1]["toggle-state"]["data"] = json!(-1);
        assert!(controls(&menu).is_none());
    }
}
