# Criar um plugin para o Next Desk

[English](../PLUGINS.md) · [Español](../es/PLUGINS.md) · [Deutsch](../de/PLUGINS.md) · [Français](../fr/PLUGINS.md) · [Italiano](../it/PLUGINS.md) · [Português (Brasil)](../pt-BR/PLUGINS.md) · [日本語](../ja/PLUGINS.md) · [简体中文](../zh-CN/PLUGINS.md)

Um plugin pode registrar comandos para os botões, uma página que ocupa o lugar da grade ou ambos. O botão **Voltar** pertence ao aplicativo anfitrião, então você pode voltar mesmo se a compilação do componente falhar. A tecla Esc também fecha a página.

| Exemplo | Interface | Limites do anfitrião |
| --- | --- | --- |
| [Sonora](../../plugins/sonora/) | Player, busca, fila e buscas salvas. | [Adaptador do protocolo 2](../../server/sonora.rs) por socket Unix ou canal nomeado do Windows. Até 100 itens seguintes e 40 resultados de busca. O servidor guarda o link e aceita um identificador temporário por até dez minutos para operar sobre o resultado exato. |
| [Serein](../../plugins/serein/) | Microfone, escuta, estado da chamada e volume do computador. | [Bandeja do Linux](../../server/serein.rs) e operações nativas de áudio declaradas no manifesto. |
| [Monitor](../../plugins/monitor/) | Histórico de CPU, memória, disco, tráfego acumulado e tempo ligado. | Leitura interna de métricas agregadas, sem nomes de processos nem caminhos. |
| [OBS Studio](../../plugins/obs/) | Quatorze comandos e campos específicos de cena e atalho. | [Cliente do OBS](../../server/obs.rs) conectado à interface de loopback local. Só aceita os comandos dos botões salvos. |

[Página do Sonora com uma fila simulada](https://remakelive.github.io/Next-Desk/pt-BR/demo.html?scene=sonora)

## Instalação pelo navegador

Em **Ajustes → Plugins → Instalar arquivo**, selecione um manifesto JSON ou escolha `manifest.json` e `Panel.vue` juntos. Você também pode distribuir os dois como JSON em um arquivo `.ndplugin` com as propriedades `manifest` e `panel` (texto Vue). O [exemplo de foco](../../examples/focus.ndplugin) inclui um esquema de duração em minutos e uma tela com opção de pausa. O temporizador desse exemplo funciona enquanto a tela estiver aberta.

O instalador compila o componente antes de pedir confirmação. Instale apenas código confiável. A interface web aceita `view`, `blank`, `counter`, `clock`, `timer`, as métricas da tabela do monitor e `monitor.read`. Para usar o teclado, abrir programas, controlar o mixer, o OBS ou outros recursos nativos, instale o manifesto no diretório do anfitrião. O instalador não baixa executáveis.

O servidor salva as instalações e os plugins desativados ao lado do painel, em `board.json.plugins.json`. Os limites são 64 pacotes, 256 KiB por manifesto, 512 KiB por componente e 8 MiB no total. Os identificadores devem ser únicos. Ao desativar ou excluir um plugin, o servidor verifica todas as pastas salvas. Se faltar alguma ação, ele mantém o catálogo ativo. Os celulares pareados não podem alterar o catálogo.

## Registrar uma extensão

O código em [Rust](../../server/plugins.rs) detecta as pastas de plugins ao lado do executável. Você pode definir outro diretório raiz com `NEXT_DESK_PLUGINS`. O arquivo opcional `default.json` nessa raiz define a grade inicial quando ainda não há um painel salvo. Se a raiz estiver vazia, o painel terá apenas o botão protegido Ajustes. O JSON do painel guarda referências às ações e seus parâmetros.

1. Coloque este manifesto em `plugins/demo/manifest.json`. Use identificadores únicos. Uma ação com `handler: "view"` abre a página do plugin com a configuração do botão. Para um pacote sem página, use `panel: false`. As ações com `internal: true` são reservadas para chamadas feitas por uma página.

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

2. Crie `plugins/demo/Panel.vue`. O único módulo que você pode importar é `vue`. Escreva as classes do WindRust de forma literal. O anfitrião fornece as propriedades `messages` com as traduções, `invoke` para as operações permitidas, `action` com o identificador e `config` com os parâmetros.

```vue
<script setup>
const props = defineProps(['config'])
</script>
<template>
  <main class="grid h-screen place-items-center text-3xl">{{ props.config.note || 'Demo' }}</main>
</template>
```

3. No computador, abra **Ajustes → Plugins → Recarregar plugins**. O código em Rust valida manifestos, identificadores e compatibilidade com o painel antes de publicar o catálogo completo. Se a alteração for rejeitada, a sessão mantém o catálogo anterior. Corrija os arquivos antes de reiniciar. O navegador compila o componente quando você o abre.
4. Em **Ajustes → Painel → Adicionar botão**, busque **Show note** (ou **Mostrar nota**), digite o texto e salve. Para remover um plugin, primeiro exclua os botões salvos dele, depois remova a pasta e recarregue o catálogo.

Você pode adicionar páginas e reutilizar operações registradas sem recompilar o Next Desk. Recursos nativos como áudio, Sonora, OBS e leitura de métricas têm adaptadores próprios em Rust. Uma nova operação do sistema exige a implementação, a validação e a compilação do adaptador correspondente. O manifesto não pode executar comandos arbitrários.

## Esquemas e idiomas

Cada título, descrição, aviso e mensagem inclui `es` e `en`. Você pode adicionar `de`, `fr`, `it`, `pt-BR`, `ja` e `zh-CN`. Se faltar o idioma escolhido, o Next Desk usa o texto em inglês daquela entrada. Para traduzir o campo do exemplo anterior, substitua a propriedade `title` dele por este objeto.

```json
{ "es": "Texto", "en": "Text", "de": "Text", "fr": "Texte", "it": "Testo", "pt-BR": "Texto", "ja": "テキスト", "zh-CN": "文本" }
```

No modelo inicial, você pode registrar em `messages` uma chave `pad.<id del botón>` trocando o trecho entre os sinais de menor e maior pelo identificador do botão. A tradução só se aplica se o rótulo em espanhol corresponder ao que foi salvo. Para destacar controles diretos como os de áudio, adicione `"keyStyle": "solid"` à ação. O tema personalizado tem prioridade sobre esse estilo.

Cada entrada de `fields` define um título por idioma e um tipo. As ações usam uma lista de chaves desses campos. São aceitas strings com limite de comprimento ou enumeração e números inteiros com limites mínimo e máximo não negativos. Use `required` para marcar campos obrigatórios e `default` para definir o valor inicial. O [manifesto do Sonora](../../plugins/sonora/manifest.json) mostra as três variantes. Traduza as chaves de uma enumeração em `messages` e mantenha o valor original no arquivo.

O registro de ações gera os grupos do seletor. O editor converte a definição em um esquema para o `SchemaForm` do Remake UI e faz a validação antes de salvar. O código em Rust valida novamente as chaves, os tipos e os limites com o mesmo manifesto. Os rótulos personalizados mantêm o idioma em que foram escritos. Alguns diagnósticos do anfitrião continuam em espanhol.

O campo `widget` permite escolher um controle compacto. Use `shortcut` para uma combinação de teclas, `application` para o identificador de um app instalado, `session` para um fluxo de áudio ou `percent` para um número inteiro entre 0 e 100. Consulte os manifestos de [teclado](../../plugins/keyboard/manifest.json), [inicializador](../../plugins/launcher/manifest.json) e [mixer](../../plugins/mixer/manifest.json). O gravador segue a ordem das teclas modificadoras do [TikTools](https://github.com/RemakeLive/plugins-example-tiktools/tree/96c25a600adcfa89dceb4d8eee11e3a76a494de8/plugins/hotkeys) sob a [licença MIT](../../plugins/keyboard/LICENSE).

Os painéis recebem `theme` e as variáveis CSS `--accent`, `--surface`, `--background`, `--radius` e `--gap`. Defina valores de reserva para o tema original. Por exemplo, use `color: var(--accent, #c0f388)`.

O Sonora usa `"suggestions": "sonora.search"`. O Rust exige uma busca interna somente para leitura do mesmo plugin. O editor envia `text` e o parâmetro opcional `filter` e salva a consulta sem o identificador temporário.

Use `"widget": "search"` para um campo de texto com ditado. Adicione `"voiceSearch": true` ao manifesto para mostrar o microfone do host. Observe `props.dictation?.value` para receber `{ text }` ou `{ focus: true }` para focar a entrada manual. O iframe não recebe áudio. Exclua controles horizontais do gesto de voltar com `data-no-swipe`.

## Compilação e permissões

O [compilador](../../src/stage/) adapta a extração de classes, a vinculação de módulos e o processamento em segundo plano do [Stage Engine](https://github.com/RemakeLive/stage-engine/tree/0e2be5e2668a47eb3e853eac96a07581fc6c4950/src/compiler) sob a [licença MIT](../../src/stage/LICENSE). O Vize e o WindRust rodam em um worker do navegador quando você abre a primeira página de um plugin. Os dois arquivos WASM compactados somam cerca de 10,3 MB nesta compilação. O navegador armazena os arquivos em cache por URL e mantém na memória o resultado da compilação de cada componente até a página ser recarregada.

O componente é montado em um iframe com `sandbox="allow-scripts"` e uma política de segurança de conteúdo que bloqueia conexões diretas de rede. Um `MessageChannel` transmite comandos e resultados. As credenciais do usuário ficam no anfitrião. Instale apenas código local confiável. O recarregamento aceita diretórios locais e não verifica assinaturas de terceiros.

No modo de edição, **Nova pasta → Tela** transforma qualquer plugin com `panel: true` em um botão que abre a tela completa. O anfitrião e os celulares pareados navegam pela mesma grade. Salvar a página do Sonora dá acesso à fila, às buscas e aos controles de reprodução. Um botão de comando individual usa apenas os parâmetros salvos. As páginas da grade compartilham as permissões do painel.

O adaptador do Sonora vem do [exemplo do TikTools](https://github.com/RemakeLive/plugins-example-tiktools/tree/96c25a600adcfa89dceb4d8eee11e3a76a494de8/plugins/sonora) sob a [licença MIT](../../plugins/sonora/LICENSE). Você não precisa executar o TikTools junto com o Next Desk.

### Serein

[Tela do Serein com dados simulados de chamada](https://remakelive.github.io/Next-Desk/pt-BR/demo.html?scene=serein)

O [menu do Serein](https://github.com/ViceVerse-cz/Serein/blob/cba7149f9544499ae88182176337b048e37767ec/crates/platform/src/tray.rs) agrupa entre separadores duas caixas de seleção de voz e a opção de desconexão. O adaptador do Linux identifica o ícone `serein` na bandeja e verifica a estrutura antes de usar as caixas. Ele determina o estado da chamada pela disponibilidade da opção de desconexão. Não solicita nomes de conta nem de canal. Só permite alterar o microfone e a escuta e exibir a janela. Se a bandeja estiver ausente ou o formato for incompatível, a seção de volume geral continua disponível.
