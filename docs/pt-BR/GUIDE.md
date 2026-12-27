# Guia do painel

[English](../GUIDE.md) · [Español](../es/GUIDE.md) · [Deutsch](../de/GUIDE.md) · [Français](../fr/GUIDE.md) · [Italiano](../it/GUIDE.md) · [Português (Brasil)](../pt-BR/GUIDE.md) · [日本語](../ja/GUIDE.md) · [简体中文](../zh-CN/GUIDE.md)

[Início](../../README.md) · [Criar um plugin](PLUGINS.md) · [Gravar a demonstração](../DEMO.md)

## Primeiros passos

Abra o Next Desk no computador e acesse [o painel local](http://127.0.0.1:5178/). Se ainda não tiver o programa, baixe o pacote do seu sistema em uma [execução da CI concluída com sucesso](https://github.com/RemakeLive/Next-Desk/actions/workflows/ci.yml). Descompacte os dois arquivos e mantenha a pasta `plugins` ao lado do executável.

[Painel inicial com controles de áudio, pastas e ferramentas](https://remakelive.github.io/Next-Desk/pt-BR/demo.html?scene=board)

Acesse **Ajustes → Painel → Idioma**. Você pode escolher espanhol, inglês, alemão, francês, italiano, português do Brasil, japonês ou chinês simplificado. O navegador salva sua escolha. Os títulos do modelo mudam de idioma e os nomes personalizados permanecem como foram escritos. Você pode usar um idioma no celular e outro no computador.

[Idioma e preferências do painel](https://remakelive.github.io/Next-Desk/pt-BR/demo.html?scene=settings)

Para praticar sem enviar comandos ao computador, toque em **Contador**. A seta circular zera a contagem. Entre em **Multimídia** para ver o conteúdo de uma pasta. As setas diagonais pequenas indicam telas que ocupam todo o painel. Toque em **Voltar** para retornar ao painel.

## Encontrar ou adicionar uma ação

Use **Ajustes → Painel → Buscar no painel** para localizar botões e páginas. No teclado, pressione Ctrl+K ou ⌘K. Ao escolher um resultado, você vê a localização dele sem executar a ação. **Adicionar botão** abre a mesma busca com todas as ações disponíveis para criar um botão.

| Aba | Para que serve |
| --- | --- |
| Tudo | Buscar por nome, campo ou comando no seu idioma, em espanhol ou em inglês. |
| Favoritos | Acessar ações que você marcou com a estrela. |
| Recentes | Voltar às últimas oito escolhas feitas neste navegador. |
| Plugins | Escolher um grupo, ver o número de resultados e filtrar por ação. A seta volta à lista de plugins. |

O campo de busca inclui uma lista de opções. Use as setas para percorrer os resultados. Page Down e Page Up avançam ou voltam seis posições. Enter seleciona a opção em destaque. Esc limpa o texto e, se o campo estiver vazio, volta à lista de plugins ou fecha a janela. No celular, toque no campo para abrir o teclado.

| Exemplo em espanhol | O que você encontra |
| --- | --- |
| `micrfono` | Ações de microfone, mesmo sem uma letra e sem o acento. |
| `@obs grabacion -pausar` | Ações de gravação no OBS, exceto as que contêm “pausar” no título. |
| `@keyboard "atajo de teclado"` | Uma expressão exata no plugin de teclado. |
| `@mixer volumen` | Controles individuais dos apps de áudio. |

Toque no microfone para ditar uma pesquisa. O Sonora mostra resultados sem iniciar a reprodução. No editor, o ditado preenche o campo de pesquisa. O navegador pode usar um serviço de voz online. Na rede local por HTTP ou sem reconhecimento de voz, use o microfone do teclado ou digite.

No editor do Sonora, digite pelo menos dois caracteres. Toque em um resultado ou pressione Enter para preencher título e artista. Você também pode salvar um texto livre. A busca não inicia a reprodução.

[Lista de plugins no celular](https://remakelive.github.io/Next-Desk/pt-BR/demo.html?scene=plugins) · [Filtro de ações de gravação no OBS](https://remakelive.github.io/Next-Desk/pt-BR/demo.html?scene=search)

## Editar em telas pequenas

Crie páginas no nível inicial. Se houver várias, use as setas ou toque no nome da página. Deslize para a esquerda para avançar ou para a direita para voltar. Também é possível usar ←/→, Page Up/Page Down, rolagem horizontal ou Shift + roda do mouse. Dentro das pastas, crie subpastas.

Em uma pasta ou plugin, pressione **Esc** ou deslize na horizontal em qualquer sentido para voltar um nível. Comece longe das bordas. Em **Ajustes → Painel** você pode ocultar o botão Voltar automático neste dispositivo. Ele aparece por padrão e volta quando você desativa os gestos. No editor, abra **Posição** e toque no destino. A engrenagem indica as configurações.

No computador, abra **Ajustes → Painel → Editar painel**. Use o menu de contexto de um botão para editá-lo diretamente. Arraste os botões para mudar a ordem ou use Alt e as setas. Toque em **Salvar** para manter as alterações. O X na barra superior descarta o rascunho inteiro.

Em telas estreitas, selecione a página por nome e número. Os ícones de pasta e lista adicionam pastas e páginas. O ícone de controles deslizantes mostra as opções de colunas, ordenação e exclusão de páginas. A página inicial não pode ser excluída. No computador, até três páginas aparecem em abas. Com mais páginas, use o seletor. No celular pareado pela rede local, as opções de personalização se limitam à navegação e às preferências locais.

Você pode mover o botão **Ajustes**, que sempre permanece no painel. Se ativar os atalhos locais, as teclas `1234`, `QWER` e `ASDF` acionam as primeiras doze posições. A ação **Enviar atalho de teclado** do plugin envia uma combinação de teclas ao computador.

O editor usa a pasta atual ou a página inicial. Em **Configuração**, procure e selecione um aplicativo ou uma sessão de áudio. Em **Aparência**, escolha uma cor, digite um símbolo, envie uma imagem ou cole um URL HTTPS e pressione a seta de importação. A galeria permite reutilizar ícones. São aceitos arquivos PNG, JPEG e WebP de até 5 MiB. Se o site bloquear o download, envie o arquivo. O backup JSON inclui os ícones salvos.

[Editor com opções da página](https://remakelive.github.io/Next-Desk/pt-BR/demo.html?scene=editor) · [Editor do tema Índigo](https://remakelive.github.io/Next-Desk/pt-BR/demo.html?scene=theme)

## Personalização

Em **Ajustes → Tema**, escolha Menta, Índigo ou Grafite, ou ajuste o fundo, os botões, a cor de destaque, os cantos e o espaçamento. Você pode uniformizar os ícones, reduzir as animações e compartilhar o tema em JSON. **Padrão** restaura o visual original. Cada navegador mantém sua escolha, inclusive na rede local. O WindRust WASM compila as cores e as medidas no navegador. O Next Desk respeita as preferências de movimento do sistema.

## Pastas e telas

No modelo inicial, **Multimídia** reúne os controles de reprodução e volume. **Sonora**, **Serein** e **Monitor** abrem as respectivas telas a partir da grade. **Voltar** retorna ao nível anterior. Os controles de navegação do navegador também funcionam. Ao recarregar, a pasta ou tela permanece aberta.

[Pasta Multimídia com controles de reprodução, volume e acesso a plugins](https://remakelive.github.io/Next-Desk/pt-BR/demo.html?scene=media)

No computador, entre no modo de edição com Ctrl+E, em **Ajustes → Painel → Editar painel** ou com um clique do botão direito em uma tecla do painel.

- **Nova pasta → Botões** agrupa os botões selecionados na ordem atual. Você pode começar com a pasta vazia. Use o ícone de pasta aberta no canto para entrar sem sair do editor e criar outra pasta dentro dela.
- Arraste um botão para o centro de uma pasta para movê-lo para dentro dela. Solte na borda para mudar a ordem na grade.
- **Nova pasta → Tela** adiciona à grade uma tela em Vue do plugin escolhido. Você pode personalizar o nome e a cor. Para telas com parâmetros, use **Adicionar botão** e escolha a ação do plugin.
- **Desagrupar e manter os botões** devolve o conteúdo ao nível superior quando há espaço e a pasta tem um único link. Se você excluir apenas o link, a página continuará disponível no seletor de páginas ou nas abas de edição.

Para concluir, toque em **Salvar**. Os painéis salvos mantêm a disposição dos botões após uma atualização. Você pode importar o [modelo inicial](../../plugins/default.json) como rascunho em **Ajustes → Painel**.

### Importar do WebDeck v2

Em **Importar como rascunho**, escolha um JSON com `schema_version: 2` e `layout.folders`. Confira a lista de itens ignorados antes de abrir o rascunho. O Next Desk converte pastas e links entre elas, Ajustes, tela cheia, recarregar, voltar, espaços vazios, métricas compatíveis, reprodução, silenciamento da saída, ajustes de volume em passos de cinco pontos, volume por app, combinações de teclas compatíveis e links HTTP(S). As cores escuras se adaptam ao fundo da grade. Scripts, credenciais e configurações de rede ficam de fora. Exporte seu painel antes de substituí-lo.

## Plugins

No computador, abra **Ajustes → Plugins** para buscar, ativar, desativar, instalar e remover pacotes web. Experimente o plugin [Foco](../../examples/focus.ndplugin) com **Instalar arquivo**, confira as ações e confirme. Depois, adicione **Sessão de foco** e escolha a duração. Consulte o [guia de plugins](PLUGINS.md) para criar os seus.

- **Enviar atalho de teclado** permite gravar ou digitar uma combinação para a janela ativa do computador. Aceita Ctrl, Alt, Shift e Meta com letras, números, F1 a F12 e teclas de navegação. No Wayland, autorize o teclado no portal da área de trabalho. O X11 exige `xdotool`, o Windows usa SendInput e o macOS exige a permissão de Acessibilidade.
- **Abrir app** busca programas instalados por nome ou identificador. Usa entradas gráficas XDG e `gtk-launch` no Linux, o menu Iniciar no Windows e pacotes da pasta Aplicativos no macOS. Quando você toca no botão, o computador verifica o identificador novamente.
- **Multimídia → Mixer** permite ajustar as sessões de áudio com controles deslizantes, passos de cinco pontos e a opção de silenciar. Em um painel antigo, use **Adicionar botão** e escolha **Mixer de apps**. Também é possível salvar um controle individual de volume ou silenciamento. Reproduza um áudio no app ao configurar o botão para localizá-lo. O Linux usa `pactl` em formato JSON e o Windows usa as sessões do Core Audio do dispositivo padrão. No macOS, a permissão de Automação permite controlar os apps Música e Spotify quando estão abertos. Ao silenciar esses dois players, o Next Desk guarda o volume anterior na memória e o reduz a zero.

- **Serein** mostra o estado da chamada, do microfone e da escuta quando o ícone do Serein está ativo na bandeja do Linux com `busctl`. Você pode ativar e desativar os dois controles e exibir a janela. Os botões inferiores regulam o som geral do computador no Linux, Windows e macOS. Se compartilhar essa tela com um celular, ele também poderá reativar o microfone do Serein.
- **Sonora** controla a reprodução, filtra a fila e busca músicas, playlists, álbuns ou artistas. Escolha um resultado para reproduzir agora, tocar em seguida ou adicionar à fila. **Abrir busca salva** mostra os resultados sem iniciar a reprodução. Requer o Sonora no computador com o protocolo 2. Você pode indicar outro socket com `SONORA_SOCKET`.
- **Monitor do sistema** mostra as métricas do computador. Há também botões individuais de CPU, memória, disco do usuário, dados enviados e recebidos e relógio. Os totais de rede somam todas as interfaces do computador, inclusive as virtuais. O espaço em disco é atualizado a cada dez segundos. Enquanto está aberto, o monitor mantém dois minutos de histórico de CPU, RAM, GPU e VRAM. Os sensores gráficos dependem do driver. O monitor consulta o DRM no Linux, o NVIDIA SMI no Linux e no Windows, os contadores dos mecanismos da GPU no Windows e o IOAccelerator no macOS. Um traço indica que o dado está indisponível.
- **OBS Studio** oferece 14 ações no editor. Para habilitá-las, ative o servidor [OBS WebSocket v5](https://github.com/obsproject/obs-websocket/blob/master/docs/generated/protocol.md) e defina `NEXT_DESK_OBS_PORT` no ambiente do Next Desk antes de iniciá-lo. Se o OBS exigir autenticação, informe também `NEXT_DESK_OBS_PASSWORD`. A conexão é local e a senha fica fora do painel.

**Os celulares pareados podem acionar todos os botões salvos**, inclusive os atalhos e a abertura de apps. A tela completa do mixer exibe as sessões de áudio e permite alterá-las. Se precisar apenas de um nível fixo, salve a ação individual e remova a tela do mixer. Confira as ações dos painéis importados antes de salvá-los. Salve um botão do Sonora com a ação **Abrir player** para dar acesso à página inteira ou escolha um único comando para limitar o acesso aos parâmetros configurados.

[Mixer com sessões simuladas](https://remakelive.github.io/Next-Desk/pt-BR/demo.html?scene=mixer)

## Compatibilidade

| Sistema do computador | Áudio e microfone | Reprodução |
| --- | --- | --- |
| Windows | O Core Audio controla os dispositivos multimídia padrão. | Teclas multimídia do sistema. |
| Linux | `pactl` com PulseAudio ou PipeWire com suporte a PulseAudio. | `gdbus` controla o primeiro player MPRIS da sessão. |
| macOS | `osascript` ajusta a saída e alterna a entrada entre zero e o nível anterior. O dispositivo precisa aceitar esse ajuste. | Spotify ou Música, nessa ordem se ambos estiverem abertos. O macOS pode pedir permissão de Automação. |

No macOS, reduzir a entrada a zero não garante que um microfone externo esteja fisicamente silenciado. O Next Desk só restaura um nível salvo durante a sessão. Se o microfone já estava em zero, ajuste primeiro a entrada no sistema.

Os contadores e temporizadores são compartilhados entre os dispositivos. Os links e a tela cheia abrem no navegador em que você toca no botão. Para copiar texto, é preciso ter permissão e usar um contexto seguro como localhost.

## Parear um celular

1. No computador, acesse o [Next Desk](http://127.0.0.1:5178) e abra **Ajustes → Rede**.
2. Escolha o IPv4 privado da rede que o celular também usa e uma porta livre entre 1024 e 65535. Toque em **Ativar rede local**.
3. Toque em **Parear celular** e escaneie o código QR. Ele expira em 60 segundos e só pode ser usado uma vez. Gere outro para cada dispositivo.
4. **Revogar acesso** encerra as sessões e cancela o convite. **Aplicar alterações** e **Desativar rede local** também revogam os acessos. Se o servidor não conseguir abrir a nova porta, a anterior continuará ativa.

As mudanças são imediatas e duram até o encerramento do processo. Ao iniciar, o servidor aceita conexões somente no computador local, a menos que você use `--lan` para ativar todos os endereços IPv4 privados disponíveis. Somente o computador local pode editar, configurar a rede local e emitir convites. **Use apenas uma rede confiável**. O tráfego usa HTTP sem criptografia. Evite expor a porta à Internet. Os dispositivos pareados podem acionar botões e ler o conteúdo deles, inclusive o texto para copiar. Evite salvar informações sigilosas.

O servidor mantém o arquivo `~/.next-desk/board.json` da versão anterior na pasta pessoal do usuário. Você pode alterar o caminho com `NEXT_DESK_FILE` e a porta com `PORT`. Inicie apenas uma instância por arquivo. Os contadores, temporizadores e acessos se perdem ao reiniciar. O celular mantém o acesso na aba por até oito horas.
