# Next Desk

Control apps, audio and OBS from a browser or a paired phone. Next Desk runs on your computer. Each folder can group buttons or open a full-screen Vue interface.

**[User guide](https://remakelive.github.io/Next-Desk/)** · **[Create plugins](https://remakelive.github.io/Next-Desk/plugins.html)** · [Watch the demo (Spanish, MP4)](https://github.com/RemakeLive/Next-Desk/raw/refs/heads/main/docs/demo/next-desk.mp4) · [Record with Playwright](docs/DEMO.md)

![Starter board with buttons and folders](docs/images/board.png)

## Open your board

1. Choose a [successful CI run](https://github.com/RemakeLive/Next-Desk/actions/workflows/ci.yml) and download the Linux or Windows artifact for your platform. For macOS 26, use a [manual verification run](docs/MACOS.md) for Apple silicon or Intel. Extract the inner ZIP or TAR.GZ as well. Keep `plugins/` next to the executable. These test packages are unsigned.
2. Run `./next-desk` on Linux or macOS, or `./next-desk.exe` in Windows PowerShell. Keep the terminal open.
3. Open [Next Desk on this computer](http://127.0.0.1:5178). If the interface opens in Spanish, select **Ajustes → Panel → Idioma → English**. Each browser remembers its language and preserves your custom button names.
4. Go to **Settings → Board → Add button**. Pick an action, press **Apply**, then **Save**.

To build from source, see [Development](docs/DEVELOPMENT.md).

## Try it in a minute

| What you want to do | Where to start |
| --- | --- |
| Adjust one app’s volume | Open **Media → Mixer** while audio is playing. On macOS, Music and Spotify are supported. |
| Send a key combination | Add **Send keyboard shortcut**, press **Record** and choose the keys. They go to the host’s active window. |
| Launch a program | Add **Open application** and search installed apps. |
| Find a button | Press Ctrl+K or ⌘K. To create one, try `@obs recording` in **Add button**. |
| Check system activity | Open **Monitor** or add CPU, GPU, memory, disk and network buttons. Some readings depend on your drivers. |
| Customize your phone | Adjust the palette and spacing under **Settings → Theme**. Each browser keeps its own preferences. |
| Install a screen | Download [Focus](https://github.com/RemakeLive/Next-Desk/raw/refs/heads/main/examples/focus.ndplugin), select **Settings → Plugins → Install file** and confirm. Add **Focus session** to the board. |

<p>
  <img src="docs/images/plugins.png" width="30%" alt="Browse plugins on a phone">
  <img src="docs/images/search.png" width="30%" alt="Search OBS recording actions">
  <img src="docs/images/theme.png" width="30%" alt="Customize colors and buttons">
</p>

## Before pairing a phone

The server starts in local mode. In **Settings → LAN**, select a private network address and enable pairing. Each QR code expires in one minute. **Use a trusted network.** The connection uses unencrypted HTTP. Paired phones can run every saved button, including keyboard shortcuts and actions that start a stream.

[Pair a phone or revoke access](docs/GUIDE.md#pair-a-phone) · [Compatibility](docs/GUIDE.md#compatibility) · [WebDeck import and feature gaps](docs/PARITY.md)

## Documentation

Use the language menu on the [documentation site](https://remakelive.github.io/Next-Desk/) to switch languages while reading either guide, or read the source on GitHub.

| Language | User guide | Plugin guide |
| --- | --- | --- |
| English | [User guide](docs/GUIDE.md) | [Create plugins](docs/PLUGINS.md) |
| Español | [Guía del panel](docs/es/GUIDE.md) | [Crear plugins](docs/es/PLUGINS.md) |
| Deutsch | [Benutzerhandbuch](docs/de/GUIDE.md) | [Plugins erstellen](docs/de/PLUGINS.md) |
| Français | [Guide du panneau](docs/fr/GUIDE.md) | [Créer des plugins](docs/fr/PLUGINS.md) |
| Italiano | [Guida utente](docs/it/GUIDE.md) | [Creare plugin](docs/it/PLUGINS.md) |
| Português (Brasil) | [Guia do usuário](docs/pt-BR/GUIDE.md) | [Criar plugins](docs/pt-BR/PLUGINS.md) |
| 日本語 | [ユーザーガイド](docs/ja/GUIDE.md) | [プラグインの作成](docs/ja/PLUGINS.md) |
| 简体中文 | [用户指南](docs/zh-CN/GUIDE.md) | [创建插件](docs/zh-CN/PLUGINS.md) |
