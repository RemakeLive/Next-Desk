# 为 Next Desk 创建插件

[English](../PLUGINS.md) · [Español](../es/PLUGINS.md) · [Deutsch](../de/PLUGINS.md) · [Français](../fr/PLUGINS.md) · [Italiano](../it/PLUGINS.md) · [Português (Brasil)](../pt-BR/PLUGINS.md) · [日本語](../ja/PLUGINS.md) · [简体中文](../zh-CN/PLUGINS.md)

插件可以注册按钮命令，也可以提供一个替代网格的页面，或同时提供这两项功能。**返回** 按钮由主程序提供，即使组件编译失败也能返回。按 Escape 键同样可以关闭页面。

| 示例 | 界面功能 | 主机端限制 |
| --- | --- | --- |
| [Sonora](../../plugins/sonora/) | 播放器、搜索、播放队列和已保存的搜索。 | [协议 2 适配器](../../server/sonora.rs)通过 Unix 套接字或 Windows 命名管道通信。最多提供接下来的 100 个队列条目和 40 条搜索结果。服务器会保留链接，并在最多十分钟内接受临时标识符，以便准确操作选定的结果。 |
| [Serein](../../plugins/serein/) | 麦克风、收听、语音状态和电脑音量。 | 使用 [Linux 系统托盘](../../server/serein.rs)和清单中声明的原生音频操作。 |
| [监控](../../plugins/monitor/) | CPU 历史记录、内存、磁盘、累计流量和运行时间。 | 在内部一次读取汇总指标，不含进程名或路径。 |
| [OBS Studio](../../plugins/obs/) | 14 个命令及场景和热键专用字段。 | [OBS 客户端](../../server/obs.rs)连接到本机回环接口。只接受已保存按钮对应的命令。 |

[显示模拟播放队列的 Sonora 页面](https://remakelive.github.io/Next-Desk/zh-CN/demo.html?scene=sonora)

## 从浏览器安装

打开 **设置 → 插件 → 从文件安装**，选择一个 JSON 清单，或同时选择 `manifest.json` 和 `Panel.vue`。也可以将二者打包成 JSON 格式的 `.ndplugin` 文件，以 `manifest` 和 `panel`（Vue 源码文本）为属性名进行分发。[专注示例](../../examples/focus.ndplugin)包含分钟数字段的定义和带暂停功能的界面。此示例中的计时器仅在界面打开期间运行。

安装程序会先编译组件，再请你确认。请仅安装可信代码。通过网页安装的插件可使用 `view`、`blank`、`counter`、`clock`、`timer`、监控表中的指标和 `monitor.read`。键盘、程序启动、混音器、OBS 等原生控制功能需要将清单安装到主机目录。安装过程不会下载可执行文件。

服务器将安装记录和已停用的插件保存在面板文件旁的 `board.json.plugins.json` 中。最多支持 64 个包，每个清单上限为 256 KiB，每个组件上限为 512 KiB，总大小不超过 8 MiB。标识符必须唯一。停用或移除插件时，服务器会检查所有已保存的文件夹。如果变更会导致某项操作缺失，服务器将保留当前目录。已配对的手机无法更改插件目录。

## 注册扩展

[Rust](../../server/plugins.rs) 会在可执行文件旁查找插件文件夹。你可以通过 `NEXT_DESK_PLUGINS` 指定其他根目录。根目录下可选的 `default.json` 文件用于定义尚无已保存面板时的初始网格。如果根目录为空，面板中只有受保护的“设置”按钮。面板的 JSON 文件保存操作引用和参数。

1. 将以下清单保存为 `plugins/demo/manifest.json`。请使用唯一的标识符。带有 `handler: "view"` 的操作会使用按钮配置打开插件页面。如果插件包没有页面，请使用 `panel: false`。带有 `internal: true` 的操作仅供页面内部调用。

```json
{
  "id": "demo",
  "version": 1,
  "panel": true,
  "title": { "es": "Demo", "en": "Demo" },
  "messages": {},
  "fields": {
    "note": {
      "type": "string", "required": true, "maxLength": 120,
      "title": { "es": "Texto", "en": "Text" }
    }
  },
  "actions": [
    { "id": "demo.show", "handler": "view", "fields": ["note"],
      "title": { "es": "Mostrar nota", "en": "Show note" } }
  ]
}
```

2. 创建 `plugins/demo/Panel.vue`。唯一可导入的模块是 `vue`。请直接使用 WindRust 类名字面量。主程序会传入四个属性。`messages` 包含翻译，`invoke` 用于调用允许的操作，`action` 提供操作标识符，`config` 包含参数。

```vue
<script setup>
const props = defineProps(['config'])
</script>
<template>
  <main class="grid h-screen place-items-center text-3xl">{{ props.config.note || 'Demo' }}</main>
</template>
```

3. 在电脑上打开 **设置 → 插件 → 重新加载插件**。Rust 会先验证清单、标识符及其与面板的兼容性，再发布完整目录。如果变更被拒绝，当前会话会保留之前的目录。请在重启前修正文件。浏览器会在打开组件时编译它。
4. 打开 **设置 → 面板 → 添加按钮**，搜索 **Mostrar nota**（英文显示为 Show note），输入文本并保存。要移除插件，请先删除已经保存的相关按钮，再移除插件文件夹并重新加载目录。

添加页面和复用已注册的操作无需重新编译 Next Desk。音频、Sonora、OBS 和指标读取等原生功能在 Rust 中有专用适配器。要添加新的系统操作，必须实现、验证并编译对应的适配器。清单无法执行任意命令。

## 字段定义与语言

每个标题、描述、提示和消息都要包含 `es` 和 `en`。还可以添加 `de`、`fr`、`it`、`pt-BR`、`ja` 和 `zh-CN`。如果某个条目缺少当前语言的译文，Next Desk 会使用该条目的英文文本。例如，要翻译上例的字段，可将其 `title` 属性替换为下面的对象。

```json
{ "es": "Texto", "en": "Text", "de": "Text", "fr": "Texte", "it": "Testo", "pt-BR": "Texto", "ja": "テキスト", "zh-CN": "文本" }
```

在初始模板中，你可以在 `messages` 中注册 `pad.<按钮 ID>` 形式的键。只有已保存的西班牙语标签与之匹配时，才会显示翻译。要突出显示音频控制等直接操作按钮，可在操作中加入 `"keyStyle": "solid"`。自定义主题优先于此样式。

`fields` 中的每个条目都需定义各语言的标题和字段类型。操作通过键名列表引用这些字段。可使用限制长度的字符串、枚举字符串，以及最小值和最大值均非负的整数。使用 `required` 标记必填项，使用 `default` 设置初始值。[Sonora 清单](../../plugins/sonora/manifest.json)展示了这三种写法。枚举键通过 `messages` 翻译，文件中保留原始值。

操作注册表生成选择器中的分组。编辑器将字段定义转换为 Remake UI 的 `SchemaForm` 所需的表单结构，并在保存前进行验证。Rust 使用同一清单再次验证键、类型和取值范围。自定义标签会保留输入时使用的语言。主机端的部分诊断消息仍以西班牙语显示。

`widget` 字段用于选择紧凑型控件。组合键用 `shortcut`，已安装应用的标识符用 `application`，音频流用 `session`，0 到 100 之间的整数用 `percent`。可参阅[键盘](../../plugins/keyboard/manifest.json)、[启动器](../../plugins/launcher/manifest.json)和[混音器](../../plugins/mixer/manifest.json)的清单。快捷键录制器依据 [TikTools](https://github.com/RemakeLive/plugins-example-tiktools/tree/96c25a600adcfa89dceb4d8eee11e3a76a494de8/plugins/hotkeys) 的修饰键排列顺序实现，遵循 [MIT 许可证](../../plugins/keyboard/LICENSE)。

插件面板会收到 `theme` 属性和 CSS 变量 `--accent`、`--surface`、`--background`、`--radius`、`--gap`。请为默认主题提供备用值，例如 `color: var(--accent, #c0f388)`。

Sonora 使用 `"suggestions": "sonora.search"`。Rust 仅允许同一插件内的只读搜索。编辑器发送 `text` 和可选的 `filter`，保存查询词而不保存临时令牌。

使用 `"widget": "search"` 为字符串字段启用听写。在清单中加入 `"voiceSearch": true` 可显示宿主的麦克风按钮。监听 `props.dictation?.value` 获取 `{ text }`，收到 `{ focus: true }` 时将焦点移到输入框。iframe 不接收音频。为横向控件添加 `data-no-swipe` 可排除返回手势。

## 编译与权限

[编译器](../../src/stage/)依据 [Stage Engine](https://github.com/RemakeLive/stage-engine/tree/0e2be5e2668a47eb3e853eac96a07581fc6c4950/src/compiler) 的[MIT 许可证](../../src/stage/LICENSE)，适配了其中的类名提取、模块链接和后台处理逻辑。第一次打开插件页面时，Vize 和 WindRust 会在浏览器的 Worker 中运行。此构建版本的两个 WASM 文件压缩后合计约为 10.3 MB。文件按 URL 缓存，各组件的编译结果会保留在内存中，直至重新加载。

组件挂载到设置了 `sandbox="allow-scripts"` 的 iframe 中，内容安全策略会阻止直接网络连接。命令和结果通过 `MessageChannel` 传递。用户凭据保留在主机上。请仅安装可信的本地代码。重新加载支持本地目录，不验证第三方签名。

在编辑模式下，使用 **新建文件夹 → 界面** 可将任何带有 `panel: true` 的插件添加为打开完整界面的按钮。主机与已配对的手机使用同一网格导航。保存 Sonora 页面会开放播放队列、搜索和播放控制权限。单个命令按钮只按已保存的参数执行操作。网格内的页面共享面板权限。

Sonora 适配器来自 [TikTools 示例](https://github.com/RemakeLive/plugins-example-tiktools/tree/96c25a600adcfa89dceb4d8eee11e3a76a494de8/plugins/sonora)，遵循 [MIT 许可证](../../plugins/sonora/LICENSE)。使用 Next Desk 时无需同时运行 TikTools。

### Serein

[显示模拟通话数据的 Serein 界面](https://remakelive.github.io/Next-Desk/zh-CN/demo.html?scene=serein)

[Serein 菜单](https://github.com/ViceVerse-cz/Serein/blob/cba7149f9544499ae88182176337b048e37767ec/crates/platform/src/tray.rs)将两个语音复选框和断开连接操作放在两条分隔线之间。Linux 适配器识别 `serein` 托盘图标，并在使用复选框前检查菜单结构。适配器根据断开连接操作是否可用来判断通话状态，不会请求账户名或频道名。它仅允许切换麦克风、切换收听状态和显示窗口。如果托盘不可用或格式不兼容，系统音量控制区仍会保留。
