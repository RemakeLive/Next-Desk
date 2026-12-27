# Next Deskのプラグインを作成する

[English](../PLUGINS.md) · [Español](../es/PLUGINS.md) · [Deutsch](../de/PLUGINS.md) · [Français](../fr/PLUGINS.md) · [Italiano](../it/PLUGINS.md) · [Português (Brasil)](../pt-BR/PLUGINS.md) · [日本語](../ja/PLUGINS.md) · [简体中文](../zh-CN/PLUGINS.md)

プラグインはボタン用のコマンド、グリッドに代わるページ、またはその両方を登録できます。**戻る** ボタンはホストが提供するため、コンポーネントのコンパイルに失敗しても元の画面に戻れます。Escapeキーでもページを閉じられます。

| 例 | 画面の機能 | ホスト側の制約 |
| --- | --- | --- |
| [Sonora](../../plugins/sonora/) | プレーヤー、検索、キュー、保存した検索。 | UnixソケットまたはWindowsの名前付きパイプで動作する[プロトコル2アダプター](../../server/sonora.rs)を使用します。次に再生する項目は最大100件、検索結果は最大40件です。サーバーはリンクを保持し、指定した結果を正確に操作するための一時IDを最長10分間受け付けます。 |
| [Serein](../../plugins/serein/) | マイク、受信音声、通話状態、パソコンの音量。 | [Linuxのシステムトレイ](../../server/serein.rs)と、マニフェストに宣言されたネイティブ音声操作を使用します。 |
| [モニター](../../plugins/monitor/) | CPUの履歴、メモリ、ディスク、累計通信量、稼働時間。 | 集計した測定値を内部で一括取得します。プロセス名やパスは含みません。 |
| [OBS Studio](../../plugins/obs/) | 14種類のコマンドと、シーンやホットキー専用の項目。 | [OBSクライアント](../../server/obs.rs)がローカルのループバックインターフェースに接続します。保存済みのボタンのコマンドのみ受け付けます。 |

[サンプルの再生キューを表示したSonoraのページ](https://remakelive.github.io/Next-Desk/ja/demo.html?scene=sonora)

## ブラウザーからインストールする

**設定 → プラグイン → ファイルからインストール** で、JSONマニフェストを選ぶか、`manifest.json` と `Panel.vue` を一緒に選びます。JSON形式の `.ndplugin` ファイルにまとめて配布することもできます。その場合、`manifest` と `panel`（Vueのソーステキスト）の2つのプロパティに格納します。[集中タイムのサンプル](../../examples/focus.ndplugin)には、時間を分単位で指定するスキーマと一時停止機能付きの画面が含まれます。このサンプルのタイマーは画面を開いている間だけ動作します。

インストーラーは確認を求める前にコンポーネントをコンパイルします。信頼できるコードのみインストールしてください。Webから利用できるのは `view`、`blank`、`counter`、`clock`、`timer`、モニターの表にある測定値、`monitor.read` です。キーボード、アプリの起動、ミキサー、OBSなどのネイティブ操作には、ホストのディレクトリにマニフェストを配置する必要があります。実行ファイルはダウンロードされません。

サーバーはインストール情報と無効化したプラグインの情報を、ボードと同じ場所の `board.json.plugins.json` に保存します。上限は64パッケージ、マニフェストごとに256 KiB、コンポーネントごとに512 KiB、合計8 MiBです。IDは重複できません。プラグインを無効化または削除する際は、保存済みの全フォルダーを確認します。必要なアクションが失われる場合は現在のカタログを維持します。ペアリング済みのスマホはカタログを変更できません。

## 拡張機能を登録する

[Rust](../../server/plugins.rs)が実行ファイルの横にあるプラグインのフォルダーを検出します。`NEXT_DESK_PLUGINS` で別のルートディレクトリを指定できます。その直下に任意で `default.json` を配置すると、保存済みのボードがないときの初期グリッドを定義できます。ルートが空の場合、ボードには削除できない「設定」ボタンだけが表示されます。ボードのJSONにはアクションへの参照とパラメーターが保存されます。

1. 次のマニフェストを `plugins/demo/manifest.json` に保存します。IDは一意にしてください。`handler: "view"` を指定したアクションは、ボタンの設定を使ってプラグインのページを開きます。ページのないパッケージでは `panel: false` を使います。`internal: true` のアクションはページからの呼び出し専用です。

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

2. `plugins/demo/Panel.vue` を作成します。インポートできるモジュールは `vue` のみです。WindRustのクラス名は文字列リテラルで指定してください。ホストは翻訳を含む `messages`、許可された操作を実行する `invoke`、アクションIDを示す `action`、パラメーターを含む `config` をプロパティとして渡します。

```vue
<script setup>
const props = defineProps(['config'])
</script>
<template>
  <main class="grid h-screen place-items-center text-3xl">{{ props.config.note || 'Demo' }}</main>
</template>
```

3. パソコンで **設定 → プラグイン → プラグインを再読み込み** を開きます。Rustはマニフェスト、ID、ボードとの互換性を検証してからカタログ全体を公開します。変更が拒否された場合、そのセッションでは以前のカタログを維持します。再起動する前にファイルを修正してください。ブラウザーはコンポーネントを開くときにコンパイルします。
4. **設定 → ボード → ボタンを追加** で **Mostrar nota**（英語表示では Show note）を検索し、テキストを入力して保存します。プラグインを取り除くには、まず保存済みのボタンを削除し、次にフォルダーを取り除いてカタログを再読み込みします。

Next Deskを再コンパイルせずにページを追加し、登録済みの操作を再利用できます。音声、Sonora、OBS、測定値の取得などのネイティブ機能にはRustで専用アダプターが用意されています。新しいシステム操作にはアダプターの実装、検証、コンパイルが必要です。マニフェストから任意のコマンドを実行することはできません。

## スキーマと言語

タイトル、説明、注意書き、メッセージにはそれぞれ `es` と `en` を含めます。`de`、`fr`、`it`、`pt-BR`、`ja`、`zh-CN` も追加できます。選択した言語がない項目には英語のテキストが表示されます。例えば、先ほどのサンプルの入力項目を翻訳するには、`title` プロパティを次のオブジェクトに置き換えます。

```json
{ "es": "Texto", "en": "Text", "de": "Text", "fr": "Texte", "it": "Testo", "pt-BR": "Texto", "ja": "テキスト", "zh-CN": "文本" }
```

初期テンプレートでは `messages` に `pad.<ボタンID>` というキーを登録できます。保存済みのスペイン語のラベルが一致する場合のみ翻訳されます。音声操作のような直接操作するボタンを目立たせるには、アクションに `"keyStyle": "solid"` を追加します。カスタムテーマを使っている場合はテーマの設定が優先されます。

`fields` の各項目には言語ごとのタイトルと型を指定します。アクションには使用する項目のキーをリストで指定します。長さに制限のある文字列、列挙型の文字列、最小値と最大値がどちらも非負の整数を利用できます。必須項目には `required`、初期値には `default` を使います。[Sonoraのマニフェスト](../../plugins/sonora/manifest.json)に3種類の例があります。列挙型のキーは `messages` で翻訳し、ファイル内には元の値を維持します。

アクションの登録内容から選択画面のグループが生成されます。エディターは定義をRemake UIの `SchemaForm` 用スキーマに変換し、保存前に検証します。Rustは同じマニフェストを使ってキー、型、範囲を再検証します。自分で付けたラベルは入力した言語のまま維持されます。ホストの診断メッセージの一部はスペイン語で表示されます。

`widget` でコンパクトな入力部品を選択できます。キーの組み合わせには `shortcut`、インストール済みアプリのIDには `application`、音声ストリームには `session`、0から100の整数には `percent` を使用します。[キーボード](../../plugins/keyboard/manifest.json)、[ランチャー](../../plugins/launcher/manifest.json)、[ミキサー](../../plugins/mixer/manifest.json)のマニフェストを参照してください。ショートカットの記録機能では[TikTools](https://github.com/RemakeLive/plugins-example-tiktools/tree/96c25a600adcfa89dceb4d8eee11e3a76a494de8/plugins/hotkeys)の修飾キーの並べ方を[MITライセンス](../../plugins/keyboard/LICENSE)のもとで利用しています。

パネルには `theme` とCSS変数 `--accent`、`--surface`、`--background`、`--radius`、`--gap` が渡されます。標準テーマ用に代替値を用意してください。例えば `color: var(--accent, #c0f388)` と指定します。

Sonora は `"suggestions": "sonora.search"` を使います。Rust は同じプラグイン内の読み取り専用検索のみを許可します。編集画面は `text` と任意の `filter` を送り、一時トークンを除いた検索語を保存します。

音声入力付きの文字列には `"widget": "search"` を使います。マニフェストに `"voiceSearch": true` を追加するとホストのマイクボタンが表示されます。`props.dictation?.value` を監視し、`{ text }` を受け取るか、`{ focus: true }` で入力欄にフォーカスを移します。iframe に音声は渡りません。横方向の操作を戻るジェスチャーから除外するには `data-no-swipe` を指定します。

## コンパイルと権限

[コンパイラー](../../src/stage/)は[Stage Engine](https://github.com/RemakeLive/stage-engine/tree/0e2be5e2668a47eb3e853eac96a07581fc6c4950/src/compiler)のクラス抽出、モジュールの連結、バックグラウンド処理を[MITライセンス](../../src/stage/LICENSE)のもとで取り入れています。最初のプラグインページを開くと、ブラウザーのワーカー内でVizeとWindRustが動作します。このビルドのWASMファイルは2つ合わせて圧縮後約10.3 MBです。URLごとにキャッシュされ、各コンポーネントのコンパイル結果は再読み込みまでメモリに保持されます。

コンポーネントは `sandbox="allow-scripts"` を設定したiframe内にマウントされ、コンテンツセキュリティポリシーでネットワークへの直接接続を遮断します。コマンドと結果は `MessageChannel` で送受信します。ユーザーの認証情報はホストに保持されます。信頼できるローカルコードのみインストールしてください。再読み込みはローカルのディレクトリに対応し、第三者の署名は検証しません。

編集時に **新規フォルダー → 画面** を選ぶと、`panel: true` のプラグインを専用画面を開くボタンとして配置できます。ホストとペアリング済みのスマホは同じグリッドから移動します。Sonoraのページを保存すると、再生キュー、検索、再生操作へのアクセスが許可されます。個別のコマンドボタンでは保存されたパラメーターだけを使って実行します。グリッド上のページはボードの権限を共有します。

Sonoraアダプターは[TikToolsのサンプル](https://github.com/RemakeLive/plugins-example-tiktools/tree/96c25a600adcfa89dceb4d8eee11e3a76a494de8/plugins/sonora)を[MITライセンス](../../plugins/sonora/LICENSE)のもとで利用しています。Next Deskと一緒にTikToolsを起動する必要はありません。

### Serein

[サンプルの通話データを表示したSereinの画面](https://remakelive.github.io/Next-Desk/ja/demo.html?scene=serein)

[Sereinのメニュー](https://github.com/ViceVerse-cz/Serein/blob/cba7149f9544499ae88182176337b048e37767ec/crates/platform/src/tray.rs)では、音声用のチェックボックス2つと切断操作が区切り線の間にまとめられています。Linuxアダプターは `serein` のトレイアイコンを識別し、チェックボックスを使う前にメニュー構造を確認します。切断操作が可能かどうかで通話状態を判定します。アカウント名やチャンネル名は要求しません。許可される操作はマイクと受信音声の切り替え、ウィンドウの表示だけです。トレイがない場合や形式に互換性がない場合でも、システム全体の音量調整は利用できます。
