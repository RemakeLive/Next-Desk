use super::{Action, Device};
use ::windows::Win32::{
    Media::Audio::{
        Endpoints::IAudioEndpointVolume, IMMDeviceEnumerator, MMDeviceEnumerator, eCapture,
        eMultimedia, eRender,
    },
    System::Com::{
        CLSCTX_ALL, COINIT_MULTITHREADED, CoCreateInstance, CoInitializeEx, CoUninitialize,
    },
    UI::Input::KeyboardAndMouse::{
        INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP, SendInput,
        VK_MEDIA_NEXT_TRACK, VK_MEDIA_PLAY_PAUSE, VK_MEDIA_PREV_TRACK,
    },
};

fn control(action: Action) -> Result<(), &'static str> {
    let key = match action {
        Action::Previous => VK_MEDIA_PREV_TRACK,
        Action::Play => VK_MEDIA_PLAY_PAUSE,
        Action::Next => VK_MEDIA_NEXT_TRACK,
        Action::Mic | Action::Mute | Action::Up | Action::Down => {
            return audio(action)
                .map_err(|_| "Comprueba el dispositivo de sonido predeterminado de Windows.");
        }
        _ => return Err("Acción desconocida."),
    };
    let events = [Default::default(), KEYEVENTF_KEYUP].map(|flags| INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT {
                wVk: key,
                dwFlags: flags,
                ..Default::default()
            },
        },
    });
    // SAFETY: the two INPUT records contain initialized keyboard data, valid for this call.
    if unsafe { SendInput(&events, size_of::<INPUT>() as i32) } != 2 {
        return Err("Windows no pudo enviar la tecla multimedia.");
    }
    Ok(())
}

fn audio(action: Action) -> ::windows::core::Result<()> {
    // SAFETY: initialize and balance COM on the same worker. All handles are
    // scoped to the closure and released before CoUninitialize, even on errors.
    unsafe {
        CoInitializeEx(None, COINIT_MULTITHREADED).ok()?;
        let result = (|| {
            let devices: IMMDeviceEnumerator =
                CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
            let flow = if action == Action::Mic {
                eCapture
            } else {
                eRender
            };
            let device = devices.GetDefaultAudioEndpoint(flow, eMultimedia)?;
            let volume: IAudioEndpointVolume = device.Activate(CLSCTX_ALL, None)?;
            let context = std::ptr::null();
            if matches!(action, Action::Mic | Action::Mute) {
                volume.SetMute(!volume.GetMute()?.as_bool(), context)
            } else {
                let step = if action == Action::Up { 0.05 } else { -0.05 };
                volume.SetMasterVolumeLevelScalar(
                    (volume.GetMasterVolumeLevelScalar()? + step).clamp(0., 1.),
                    context,
                )
            }
        })();
        CoUninitialize();
        result
    }
}

impl Device {
    pub(super) async fn platform(&mut self, action: Action) -> Result<(), &'static str> {
        tokio::task::spawn_blocking(move || control(action))
            .await
            .map_err(|_| "Fallo de control de Windows.")?
    }
}
