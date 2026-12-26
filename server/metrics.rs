use serde_json::{Value, json};
use std::{
    sync::{LazyLock, Mutex},
    time::{Duration, Instant},
};
use sysinfo::{DiskRefreshKind, Disks, Networks, System};

#[derive(Default)]
struct Metrics {
    system: System,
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
        let local = graphics(std::path::Path::new("/sys/class/drm"));
        #[cfg(not(target_os = "linux"))]
        let local = (None, None);
        state.graphics = if local.0.is_none() {
            let fallback = graphics_sample();
            (fallback.0, local.1.or(fallback.1))
        } else {
            local
        };
    }
    let sys = &state.system;
    let gib = |n: u64| ((n as f64 / 1073741824.) * 10.).round() / 10.;
    let mut data = json!({
        "cpu":sys.global_cpu_usage().round() as u32,
        "ram":100*sys.used_memory()/sys.total_memory().max(1),
        "total":gib(sys.total_memory()),"used":gib(sys.used_memory()),"uptime":System::uptime()
    });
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
        gpu = gpu.max(read("gpu_busy_percent").filter(|n| *n <= 100).or_else(|| {
            if fs_hex(&path, "vendor")? != 0x1002 || fs_hex(&path, "device")? != 0x13fe {
                return None;
            }
            bc250_activity(&std::fs::read(path.join("gpu_metrics")).ok()?)
        }));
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

#[cfg(target_os = "linux")]
fn fs_hex(path: &std::path::Path, key: &str) -> Option<u16> {
    u16::from_str_radix(
        std::fs::read_to_string(path.join(key))
            .ok()?
            .trim()
            .trim_start_matches("0x"),
        16,
    )
    .ok()
}
#[cfg(target_os = "linux")]
fn bc250_activity(bytes: &[u8]) -> Option<u64> {
    // Linux kgd_pp_interface.h, gpu_metrics_v2_2: average_gfx_activity in hundredths on BC-250.
    if bytes.len() != 128 || bytes[..4] != [128, 0, 2, 2] {
        return None;
    }
    let value = u16::from_le_bytes([bytes[28], bytes[29]]);
    (value <= 10000).then_some((value as u64 + 50) / 100)
}
#[cfg(all(test, target_os = "linux"))]
#[test]
fn bc250_requires_known_table() {
    let mut data = [0u8; 128];
    data[..4].copy_from_slice(&[128, 0, 2, 2]);
    data[28..30].copy_from_slice(&4376u16.to_le_bytes());
    assert_eq!(bc250_activity(&data), Some(44));
    data[3] = 3;
    assert_eq!(bc250_activity(&data), None);
}

type Graphics = (Option<u64>, Option<u64>);
// Slow driver tools must not delay the desk response. Keep one sample in flight.
fn graphics_sample() -> Graphics {
    #[derive(Default)]
    struct Sample {
        value: Graphics,
        at: Option<Instant>,
        pending: bool,
    }
    static LAST: Mutex<Sample> = Mutex::new(Sample {
        value: (None, None),
        at: None,
        pending: false,
    });
    let Ok(mut last) = LAST.lock() else {
        return (None, None);
    };
    if !last.pending
        && due(&mut last.at, 3)
        && let Ok(runtime) = tokio::runtime::Handle::try_current()
    {
        last.pending = true;
        runtime.spawn(async {
            let value = driver_sample().await;
            if let Ok(mut sample) = LAST.lock() {
                sample.value = value;
                sample.pending = false;
            }
        });
    }
    last.value
}
async fn driver_sample() -> Graphics {
    use crate::controls::command;
    #[cfg(any(windows, target_os = "linux"))]
    if let Ok(data) = command(
        "nvidia-smi",
        &[
            "--query-gpu=utilization.gpu,memory.used,memory.total",
            "--format=csv,noheader,nounits",
        ],
        "GPU",
    )
    .await
    {
        let mut gpu = None;
        let mut vram = None;
        for line in data.lines() {
            let mut cols = line.split(',').map(|v| v.trim().parse::<u64>().ok());
            gpu = gpu.max(cols.next().flatten().filter(|v| *v <= 100));
            if let (Some(Some(n)), Some(Some(total))) = (cols.next(), cols.next())
                && total > 0
            {
                vram = vram.max(Some(n.min(total).saturating_mul(100) / total));
            }
        }
        if gpu.is_some() {
            return (gpu, vram);
        }
    }
    #[cfg(windows)]
    if let Ok(data)=command("powershell.exe",&["-NoProfile","-NonInteractive","-Command",r#"Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine | Group-Object { $_.Name -replace '^pid_[0-9]+_', '' } | ForEach-Object { ($_.Group | Measure-Object UtilizationPercentage -Sum).Sum } | Measure-Object -Maximum | Select-Object -ExpandProperty Maximum"#],"GPU").await{
        return (data.parse::<u64>().ok().map(|n|n.min(100)),None)
    }
    #[cfg(target_os = "macos")]
    if let Ok(data) = command(
        "/usr/sbin/ioreg",
        &["-r", "-c", "IOAccelerator", "-d", "1", "-l"],
        "GPU",
    )
    .await
    {
        let usage = data
            .split(r#""Device Utilization %""#)
            .skip(1)
            .filter_map(|s| {
                s.trim_start()
                    .strip_prefix('=')?
                    .trim_start()
                    .split(|c: char| !c.is_ascii_digit())
                    .next()?
                    .parse::<u64>()
                    .ok()
            })
            .filter(|n| *n <= 100)
            .max();
        return (usage, None);
    }
    (None, None)
}
