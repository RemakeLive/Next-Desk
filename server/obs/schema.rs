use super::Error;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::{collections::HashMap, sync::LazyLock};

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Inventory {
    pub revision: String,
    pub scopes: Vec<String>,
    pub requests: Vec<Request>,
    pub events: Vec<Event>,
    pub event_bits: HashMap<String, EventBit>,
}

#[derive(Deserialize, Serialize)]
pub struct Request {
    pub name: String,
    pub category: String,
    pub since: String,
    pub deprecated: bool,
    #[serde(default)]
    pub compatibility: bool,
    pub scope: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reason: Option<String>,
    pub input: Vec<Field>,
    pub output: Vec<Field>,
}

#[derive(Deserialize, Serialize)]
pub struct Event {
    pub name: String,
    pub category: String,
    pub since: String,
    pub subscription: String,
    pub scope: String,
    pub output: Vec<Field>,
}

#[derive(Deserialize, Serialize)]
pub struct EventBit {
    pub mask: u32,
    pub since: String,
}

#[derive(Deserialize, Serialize)]
pub struct Field {
    pub name: String,
    #[serde(rename = "type")]
    pub kind: String,
    #[serde(default)]
    pub optional: bool,
    #[serde(default)]
    pub integer: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub min: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub max: Option<f64>,
}

pub static INVENTORY: LazyLock<Inventory> = LazyLock::new(|| {
    serde_json::from_str(include_str!("inventory.json")).expect("bundled OBS inventory")
});

pub fn request(name: &str) -> Option<&'static Request> {
    INVENTORY.requests.iter().find(|r| r.name == name)
}

pub fn event(name: &str) -> Option<&'static Event> {
    INVENTORY.events.iter().find(|e| e.name == name)
}

pub fn version(s: &str) -> Option<[u32; 3]> {
    let mut parts = s.split(['-', '+']).next()?.split('.');
    Some([
        parts.next()?.parse().ok()?,
        parts.next()?.parse().ok()?,
        parts.next()?.parse().ok()?,
    ])
}

pub fn subscriptions(server_version: &str) -> u32 {
    INVENTORY
        .events
        .iter()
        .filter(|e| e.scope != "blocked")
        .fold(0, |mask, event| {
            let bit = &INVENTORY.event_bits[&event.subscription];
            if version(&bit.since) <= version(server_version) {
                mask | bit.mask
            } else {
                mask
            }
        })
}

fn get<'a>(value: &'a Value, path: &str) -> Option<&'a Value> {
    path.split('.').try_fold(value, |value, key| value.get(key))
}

fn has_type(kind: &str, value: &Value) -> bool {
    match kind {
        "String" => value.is_string(),
        "Number" => value.is_number(),
        "Boolean" => value.is_boolean(),
        "Object" => value.is_object(),
        "Any" => true,
        "Array<String>" => value
            .as_array()
            .is_some_and(|a| a.iter().all(Value::is_string)),
        "Array<Object>" => value
            .as_array()
            .is_some_and(|a| a.iter().all(Value::is_object)),
        _ => false,
    }
}

fn bounded(value: &Value, depth: u8) -> bool {
    depth < 12
        && match value {
            Value::Object(values) => {
                values.len() <= 96
                    && values.iter().all(|(key, v)| {
                        key.len() <= 256
                            && !matches!(key.as_str(), "__proto__" | "constructor" | "prototype")
                            && bounded(v, depth + 1)
                    })
            }
            Value::Array(values) => {
                values.len() <= 256 && values.iter().all(|v| bounded(v, depth + 1))
            }
            Value::String(text) => text.len() <= 8192 && !text.contains('\0'),
            _ => true,
        }
}

impl Request {
    pub fn is_mutation(&self) -> bool {
        !self.name.starts_with("Get")
    }

    pub fn validate(&self, args: &mut Value) -> Result<(), Error> {
        if self.scope == "blocked" {
            return Err(Error::Restricted);
        }
        if !bounded(args, 0) || args.to_string().len() > 24 * 1024 {
            return Err(Error::Invalid(
                "Arguments are too large or too deeply nested.".into(),
            ));
        }
        let object = args
            .as_object()
            .ok_or_else(|| Error::Invalid("Expected an arguments object.".into()))?;
        for key in object.keys() {
            if !self.input.iter().any(|f| &f.name == key) {
                return Err(Error::Invalid(format!("Unexpected field: {key}.")));
            }
        }
        for field in &self.input {
            let Some(value) = get(args, &field.name) else {
                if field.optional {
                    continue;
                }
                return Err(Error::Invalid(format!("Required field: {}.", field.name)));
            };
            let valid = has_type(&field.kind, value)
                && value.as_f64().is_none_or(|n| {
                    (!field.integer
                        || (value.is_i64() || value.is_u64()) && n.abs() <= 9_007_199_254_740_991.0)
                        && field.min.is_none_or(|min| n >= min)
                        && field.max.is_none_or(|max| n <= max)
                });
            if !valid {
                return Err(Error::Invalid(format!("Invalid field: {}.", field.name)));
            }
        }
        // Upstream marks the members of these alternative groups as optional.
        for base in ["input", "source", "scene"] {
            let name = format!("{base}Name");
            let id = format!("{base}Uuid");
            if self.input.iter().any(|f| f.name == name && f.optional)
                && self.input.iter().any(|f| f.name == id)
                && [name.as_str(), id.as_str()].iter().all(|key| {
                    args.get(key)
                        .and_then(Value::as_str)
                        .is_none_or(|s| s.trim().is_empty())
                })
            {
                return Err(Error::Invalid(format!("Provide {name} or {id}.")));
            }
        }
        if self.name == "SetInputVolume"
            && args.get("inputVolumeMul").is_some() == args.get("inputVolumeDb").is_some()
        {
            return Err(Error::Invalid("Provide exactly one volume scale.".into()));
        }
        for (field, keys) in [
            ("keyModifiers", &["shift", "control", "alt", "command"][..]),
            ("inputAudioTracks", &["1", "2", "3", "4", "5", "6"][..]),
        ] {
            if args.get(field).is_some_and(|value| {
                value.as_object().is_none_or(|values| {
                    values
                        .iter()
                        .any(|(key, value)| !keys.contains(&key.as_str()) || !value.is_boolean())
                })
            }) {
                return Err(Error::Invalid(format!("Invalid field: {field}.")));
            }
        }
        if self.name == "GetSourceScreenshot" {
            if !matches!(
                args["imageFormat"].as_str(),
                Some("png" | "jpeg" | "jpg" | "webp")
            ) || ["imageWidth", "imageHeight"]
                .iter()
                .any(|k| args[k].as_u64().is_some_and(|n| n > 960))
            {
                return Err(Error::Invalid(
                    "Use PNG, JPEG or WebP up to 960 × 540.".into(),
                ));
            }
            args["imageWidth"] = args["imageWidth"].as_u64().unwrap_or(640).into();
            let height = args["imageHeight"].as_u64().unwrap_or(360);
            if height > 540 {
                return Err(Error::Invalid("Maximum screenshot height is 540.".into()));
            }
            args["imageHeight"] = height.into();
        }
        // Settings returned to clients are redacted. Merge patches so omitted keys,
        // including secrets unreadable here, stay in OBS.
        if self.input.iter().any(|f| f.name == "overlay") {
            if args["overlay"] == false {
                return Err(Error::Invalid(
                    "Use OBS to replace complete settings. Next Desk applies patches.".into(),
                ));
            }
            args["overlay"] = true.into();
        }
        Ok(())
    }

    pub fn adapt(&self, args: &mut Value, server_version: &str) -> Result<(), Error> {
        let Some(version) = version(server_version) else {
            return Ok(());
        };
        let oldest = super::schema::version(&self.since).unwrap_or([5, 0, 0]);
        if version < oldest {
            return Err(Error::Unavailable);
        }
        // Canvas addressing is an opt-in extension. Never discard a specific
        // canvas and accidentally apply the command to the default canvas.
        if version < [5, 7, 0] && args.get("canvasUuid").is_some() {
            return Err(Error::Unavailable);
        }
        // Earlier servers require names. If the operator supplied both, keep the
        // stable UUID on modern servers and use the supplied name on old ones.
        if version < [5, 4, 0] {
            let object = args.as_object_mut().expect("validated arguments");
            for (id, name) in [
                ("sourceUuid", "sourceName"),
                ("sceneUuid", "sceneName"),
                ("inputUuid", "inputName"),
                ("destinationSceneUuid", "destinationSceneName"),
            ] {
                if object.contains_key(id) {
                    if !object.contains_key(name) {
                        return Err(Error::Unavailable);
                    }
                    object.remove(id);
                }
            }
        }
        Ok(())
    }
}

fn sensitive_key(key: &str) -> bool {
    let key = key.to_ascii_lowercase();
    [
        "password",
        "token",
        "secret",
        "credential",
        "passphrase",
        "cookie",
        "auth",
        "apikey",
        "api_key",
        "accesskey",
        "access_key",
        "streamkey",
        "stream_key",
        "privatekey",
        "private_key",
        "path",
        "directory",
        "filename",
        "url",
        "server",
        "address",
    ]
    .iter()
    .any(|part| key.contains(part))
        || matches!(key.as_str(), "key" | "file" | "local_file" | "playlist")
}

fn private_text(s: &str) -> bool {
    s.starts_with(['/', '\\', '~'])
        || s.contains("://")
        || s.as_bytes().get(1) == Some(&b':')
            && matches!(s.as_bytes().get(2), Some(b'/' | b'\\'))
            && s.as_bytes().first().is_some_and(u8::is_ascii_alphabetic)
}

fn scrub(value: Value, depth: u8) -> Value {
    if depth == 12 {
        return Value::Null;
    }
    match value {
        Value::Array(values) => Value::Array(
            values
                .into_iter()
                .take(1024)
                .map(|v| scrub(v, depth + 1))
                .collect(),
        ),
        Value::Object(values) => Value::Object(
            values
                .into_iter()
                .filter_map(|(k, v)| {
                    (!sensitive_key(&k)
                        && !private_text(&k)
                        && !matches!(k.as_str(), "__proto__" | "constructor" | "prototype"))
                    .then(|| (k, scrub(v, depth + 1)))
                })
                .collect(),
        ),
        Value::String(s) if private_text(&s) || s.len() > 8192 => Value::Null,
        v => v,
    }
}

pub fn project(fields: &[Field], data: Value, screenshot: bool) -> Value {
    let Some(mut values) = data.as_object().cloned() else {
        return Value::Object(Map::new());
    };
    let mut output = Map::new();
    for field in fields {
        if field.name.contains('.') || sensitive_key(&field.name) {
            continue;
        }
        let Some(value) = values.remove(&field.name) else {
            continue;
        };
        if !value.is_null() && !has_type(&field.kind, &value) {
            continue;
        }
        if field.name == "imageData" {
            if screenshot
                && value.as_str().is_some_and(|v| {
                    v.len() <= 1_400_000
                        && [
                            "data:image/png;base64,",
                            "data:image/jpeg;base64,",
                            "data:image/jpg;base64,",
                            "data:image/webp;base64,",
                        ]
                        .iter()
                        .any(|prefix| {
                            v.strip_prefix(prefix).is_some_and(|s| {
                                !s.is_empty()
                                    && s.bytes().all(|b| {
                                        b.is_ascii_alphanumeric() || matches!(b, b'+' | b'/' | b'=')
                                    })
                            })
                        })
                })
            {
                output.insert(field.name.clone(), value);
            }
        } else {
            output.insert(field.name.clone(), scrub(value, 0));
        }
    }
    Value::Object(output)
}
