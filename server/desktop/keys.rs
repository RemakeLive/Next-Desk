use super::{INVALID, Result};
// Shared vocabulary across the recorder, Linux keysyms, Windows virtual keys and macOS key codes.
pub fn parse(raw: &str) -> Result<Vec<String>> {
    let mut keys = Vec::new();
    let mut terminal = false;
    for token in raw.split('+') {
        let s = token.trim().to_ascii_lowercase();
        let key = match s.as_str() {
            "control" => "ctrl",
            "option" => "alt",
            "super" | "cmd" | "win" | "command" => "meta",
            "esc" => "escape",
            "return" => "enter",
            "arrowup" => "up",
            "arrowdown" => "down",
            "arrowleft" => "left",
            "arrowright" => "right",
            s => s,
        };
        if terminal || keys.iter().any(|k| k == key) || keys.len() >= 5 {
            return Err(INVALID);
        }
        if !matches!(key, "ctrl" | "shift" | "alt" | "meta") {
            if code(key).is_none() {
                return Err(INVALID);
            }
            terminal = true;
        }
        keys.push(key.to_owned());
    }
    if !terminal {
        return Err(INVALID);
    }
    Ok(keys)
}
// X11 keysym, virtual key, ANSI key code.
pub fn code(key: &str) -> Option<(i32, u16, u16)> {
    if let Some(i) = "abcdefghijklmnopqrstuvwxyz0123456789"
        .bytes()
        .position(|b| key.as_bytes() == [b])
    {
        let c = key.as_bytes()[0];
        return Some((
            c.into(),
            c.to_ascii_uppercase().into(),
            [
                0, 11, 8, 2, 14, 3, 5, 4, 34, 38, 40, 37, 46, 45, 31, 35, 12, 15, 1, 17, 32, 9, 13,
                7, 16, 6, 29, 18, 19, 20, 21, 23, 22, 26, 28, 25,
            ][i],
        ));
    }
    if let Some(n) = key
        .strip_prefix('f')
        .and_then(|n| n.parse::<u16>().ok())
        .filter(|n| (1..=12).contains(n))
        && key == format!("f{n}")
    {
        return Some((
            0xffbd + i32::from(n),
            0x6f + n,
            [122, 120, 99, 118, 96, 97, 98, 100, 101, 109, 103, 111][n as usize - 1],
        ));
    }
    Some(match key {
        "ctrl" => (0xffe3, 17, 59),
        "alt" => (0xffe9, 18, 58),
        "shift" => (0xffe1, 16, 56),
        "meta" => (0xffeb, 91, 55),
        "enter" => (0xff0d, 13, 36),
        "escape" => (0xff1b, 27, 53),
        "tab" => (0xff09, 9, 48),
        "space" => (32, 32, 49),
        "delete" => (0xffff, 46, 117),
        "backspace" => (0xff08, 8, 51),
        "left" => (0xff51, 37, 123),
        "right" => (0xff53, 39, 124),
        "up" => (0xff52, 38, 126),
        "down" => (0xff54, 40, 125),
        "home" => (0xff50, 36, 115),
        "end" => (0xff57, 35, 119),
        "pageup" => (0xff55, 33, 116),
        "pagedown" => (0xff56, 34, 121),
        _ => return None,
    })
}
#[test]
fn single_chord_only() {
    assert_eq!(parse("Ctrl+Shift+K").unwrap(), ["ctrl", "shift", "k"]);
    assert_eq!(parse("Cmd+F12").unwrap(), ["meta", "f12"]);
    for bad in [
        "",
        "Ctrl+",
        "ctrl+ctrl+s",
        "Ctrl+Shift",
        "A+B",
        "F13",
        "A; sleep",
        "--help",
    ] {
        assert!(parse(bad).is_err())
    }
}
