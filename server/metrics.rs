use serde_json::{Value, json};
use std::{
    sync::{LazyLock, Mutex},
    time::{Duration, Instant},
};
use sysinfo::{DiskRefreshKind, Disks, Networks, System};

#[derive(Default)]
struct Metrics {
    system: System,
    #[cfg(target_os = "linux")]
    graphics: (Option<u64>, Option<u64>),
    networks: Networks,
    disks: Disks,
    updated: Option<Instant>,
    net_at: Option<Instant>,
    disk_at: Option<Instant>,
}

fn due(last: &mut Option<Instant>, seconds: u64) -> bool {
    if last.is_some_and(|t| t.elapsed() < Duration::from_secs(seconds)) {
        return false;
    }
    *last = Some(Instant::now());
    true
}

fn storage(data: &mut Value, total: u64, available: u64) {
    if total == 0 {
        return;
    }
    let used = total.saturating_sub(available);
    data["disk"] = json!(((used as f64 / total as f64) * 100.).round() as u32);
    data["capacity"] = json!(total);
    data["free"] = json!(available.min(total));
}

// Only return numeric aggregates. Mount points, interface names and addresses stay local.
pub fn metrics(disk: bool, network: bool) -> Result<Value, &'static str> {
    static METRICS: LazyLock<Mutex<Metrics>> = LazyLock::new(|| Mutex::new(Metrics::default()));
    let mut state = METRICS.lock().map_err(|_| "Monitor no disponible.")?;
    if due(&mut state.updated, 1) {
        state.system.refresh_cpu_usage();
        state.system.refresh_memory();
        #[cfg(target_os = "linux")]
        {
            state.graphics = graphics(std::path::Path::new("/sys/class/drm"));
        }
    }
    let sys = &state.system;
    let gib = |n: u64| ((n as f64 / 1073741824.) * 10.).round() / 10.;
    let mut data = json!({
        "cpu":sys.global_cpu_usage().round() as u32,
        "ram":100*sys.used_memory()/sys.total_memory().max(1),
        "total":gib(sys.total_memory()),"used":gib(sys.used_memory()),"uptime":System::uptime()
    });
    #[cfg(target_os = "linux")]
    {
        data["gpu"] = json!(state.graphics.0);
        data["vram"] = json!(state.graphics.1);
    }
    if network {
        if due(&mut state.net_at, 1) {
            state.networks.refresh(true)
        }
        let (mut upload, mut download) = (0u64, 0u64);
        for link in state.networks.values() {
            upload = upload.saturating_add(link.total_transmitted());
            download = download.saturating_add(link.total_received());
        }
        data["upload"] = json!(upload);
        data["download"] = json!(download);
    }
    if disk && let Some(home) = std::env::home_dir() {
        if due(&mut state.disk_at, 10) {
            state
                .disks
                .refresh_specifics(true, DiskRefreshKind::nothing().with_storage());
        }
        if let Some(drive) = state
            .disks
            .list()
            .iter()
            .filter(|d| home.starts_with(d.mount_point()))
            .max_by_key(|d| d.mount_point().components().count())
        {
            storage(&mut data, drive.total_space(), drive.available_space());
        }
    }
    Ok(data)
}

#[test]
fn unknown_or_inconsistent_storage_is_handled() {
    let mut data = json!({});
    storage(&mut data, 0, 0);
    assert!(data.get("disk").is_none());
    storage(&mut data, 400, 100);
    assert_eq!(data, json!({"capacity":400,"free":100,"disk":75}));
    storage(&mut data, 100, 120);
    assert_eq!(data["disk"], 0);
    assert_eq!(data["free"], 100);
}

#[cfg(target_os = "linux")]
fn graphics(root: &std::path::Path) -> (Option<u64>, Option<u64>) {
    // Report the busiest readable adapter and highest memory pressure independently.
    let (mut gpu, mut vram) = (None, None);
    let Ok(cards) = std::fs::read_dir(root) else {
        return (gpu, vram);
    };
    for card in cards.flatten() {
        if !card
            .file_name()
            .to_string_lossy()
            .strip_prefix("card")
            .is_some_and(|s| s.parse::<u16>().is_ok())
        {
            continue;
        }
        let path = card.path().join("device");
        let read = |file: &str| {
            std::fs::read_to_string(path.join(file))
                .ok()?
                .trim()
                .parse::<u64>()
                .ok()
        };
        gpu = gpu.max(read("gpu_busy_percent").filter(|n| *n <= 100));
        if let (Some(used), Some(total)) = (read("mem_info_vram_used"), read("mem_info_vram_total"))
            && total > 0
        {
            vram = vram.max(Some(
                ((used.min(total) as f64 / total as f64) * 100.).round() as u64,
            ))
        }
    }
    (gpu, vram)
}

#[cfg(all(test, target_os = "linux"))]
#[test]
fn graphics_counters_are_independent() {
    let root = tempfile::tempdir().unwrap();
    let device = root.path().join("card1/device");
    std::fs::create_dir_all(&device).unwrap();
    std::fs::write(device.join("mem_info_vram_used"), "4").unwrap();
    std::fs::write(device.join("mem_info_vram_total"), "5").unwrap();
    assert_eq!(graphics(root.path()), (None, Some(80)));
    std::fs::write(device.join("gpu_busy_percent"), "33\n").unwrap();
    assert_eq!(graphics(root.path()), (Some(33), Some(80)));
}
