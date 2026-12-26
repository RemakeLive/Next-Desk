mod api;
mod board;
mod controls;
mod metrics;
mod obs;
mod plugins;
mod sonora;

use axum::{
    Router,
    body::Body,
    extract::{DefaultBodyLimit, Request},
    http::{HeaderValue, StatusCode},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::any,
};
use rust_embed::RustEmbed;
use std::{
    env, io,
    net::{Ipv4Addr, SocketAddr},
    path::PathBuf,
};
use tokio::net::TcpListener;

#[derive(RustEmbed)]
#[folder = "dist/"]
struct Assets;

async fn asset(req: Request) -> Response {
    let path = req.uri().path().trim_start_matches('/');
    let path = if path.is_empty() { "index.html" } else { path };
    let mime = match path.rsplit('.').next() {
        Some("wasm") => "application/wasm",
        Some("html") => "text/html; charset=utf-8",
        Some("js") => "text/javascript",
        Some("css") => "text/css",
        Some("svg") => "image/svg+xml",
        Some("txt") => "text/plain",
        _ => return StatusCode::NOT_FOUND.into_response(),
    };
    match Assets::get(path) {
        Some(file) => {
            let compressed = mime == "application/wasm" && file.data.starts_with(&[0x1f, 0x8b]);
            let mut response =
                ([("content-type", mime)], Body::from(file.data.into_owned())).into_response();
            if compressed {
                response
                    .headers_mut()
                    .insert("content-encoding", HeaderValue::from_static("gzip"));
            }
            response
        }
        None => StatusCode::NOT_FOUND.into_response(),
    }
}
async fn headers(req: Request, next: Next) -> Response {
    let hashed = req.uri().path().starts_with("/assets/");
    let plugin = req.uri().path() == "/plugin.html";
    let mut response = next.run(req).await;
    let headers = response.headers_mut();
    headers.insert(
        "x-content-type-options",
        HeaderValue::from_static("nosniff"),
    );
    headers.insert("x-frame-options", HeaderValue::from_static("DENY"));
    headers.insert("referrer-policy", HeaderValue::from_static("no-referrer"));
    headers.insert(
        "cache-control",
        HeaderValue::from_static(if hashed {
            "private, max-age=31536000, immutable"
        } else {
            "no-store"
        }),
    );
    if plugin {
        headers.insert("x-frame-options", HeaderValue::from_static("SAMEORIGIN"));
        headers.insert("content-security-policy",HeaderValue::from_static("sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; form-action 'none'; frame-ancestors 'self'; base-uri 'none'"));
        return response;
    }
    headers.insert("content-security-policy",HeaderValue::from_static("default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'"));
    response
}
fn router(state: api::Endpoint) -> Router {
    Router::new()
        .route("/api/{route}", any(api::handle))
        .fallback_service(axum::routing::get(asset))
        .layer(DefaultBodyLimit::max(4 * 1024 * 1024))
        .layer(middleware::from_fn(headers))
        .with_state(state)
}

async fn lan_listeners(port: u16) -> io::Result<Vec<(SocketAddr, TcpListener)>> {
    let mut listeners = vec![];
    for iface in if_addrs::get_if_addrs()? {
        if let std::net::IpAddr::V4(ip) = iface.ip()
            && ip.is_private()
        {
            let addr = SocketAddr::from((ip, port));
            match TcpListener::bind(addr).await {
                Ok(listener) => listeners.push((addr, listener)),
                Err(e) => eprintln!("No se pudo abrir {addr}: {e}"),
            }
        }
    }
    if listeners.is_empty() {
        eprintln!("Sin interfaces privadas disponibles. Acceso solo local.")
    }
    Ok(listeners)
}
#[tokio::main]
async fn main() -> io::Result<()> {
    let lan = env::args().any(|arg| arg == "--lan");
    let port = env::var("PORT")
        .unwrap_or_else(|_| "5178".into())
        .parse::<u16>()
        .map_err(io::Error::other)?;
    let file = match env::var_os("NEXT_DESK_FILE") {
        Some(path) => PathBuf::from(path),
        None => env::home_dir()
            .ok_or_else(|| io::Error::other("No se encontró el directorio personal."))?
            .join(".next-desk/board.json"),
    };
    let local = TcpListener::bind((Ipv4Addr::LOCALHOST, port)).await?;
    let address = local.local_addr()?;
    let listeners = if lan {
        lan_listeners(address.port()).await?
    } else {
        vec![]
    };
    let shared = api::Desk::load(file, listeners.iter().map(|(addr, _)| *addr).collect())?;
    // Each interface has its own router. The Host header cannot switch a LAN
    // connection to the privileged loopback endpoint.
    for (addr, listener) in listeners {
        let app = router(api::Endpoint::new(shared.clone(), addr));
        tokio::spawn(async move {
            if let Err(e) = axum::serve(listener, app).await {
                eprintln!("{addr}: {e}")
            }
        });
    }
    println!("Next Desk · http://{address}");
    remakelive_host::http::serve(local, router(api::Endpoint::new(shared, address)), async {
        let _ = tokio::signal::ctrl_c().await;
    })
    .await
}
