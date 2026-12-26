use base64::{Engine, engine::general_purpose::STANDARD};
use sha2::{Digest, Sha256};
use std::io::Cursor;

const PREFIX: &str = "data:image/png;base64,";
const INVALID: &str = "Invalid icon. Use a PNG up to 128 × 128 pixels.";

// Only the editor fetches external URLs. Neither Rust nor paired clients contact them.
pub fn register(image: &str) -> Result<String, &'static str> {
    if image.len() > 96 * 1024 {
        return Err(INVALID);
    }
    let bytes = STANDARD
        .decode(image.strip_prefix(PREFIX).ok_or(INVALID)?)
        .map_err(|_| INVALID)?;
    let mut decoder =
        png::Decoder::new_with_limits(Cursor::new(&bytes), png::Limits { bytes: 512 * 1024 });
    decoder.set_ignore_text_chunk(true);
    decoder.set_ignore_iccp_chunk(true);
    let mut reader = decoder.read_info().map_err(|_| INVALID)?;
    let info = reader.info();
    if info.width > 128 || info.height > 128 || info.animation_control.is_some() {
        return Err(INVALID);
    }
    let mut pixels = vec![0; reader.output_buffer_size().ok_or(INVALID)?];
    reader.next_frame(&mut pixels).map_err(|_| INVALID)?;
    reader.finish().map_err(|_| INVALID)?;
    Ok(format!("{:x}", Sha256::digest(&bytes)))
}
