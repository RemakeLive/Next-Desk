# Next Desk

Controla el sonido y la reproducción del ordenador, lleva la cuenta de eventos o inicia un temporizador con el teclado, una pantalla táctil o un móvil vinculado. Organiza hasta 16 páginas con 32 botones cada una y abre plugins que aprovechan toda la pantalla.

[Comparativa con WebDeck](docs/PARITY.md) · [Crear un plugin Vue](docs/PLUGINS.md)

![Next Desk con botones de audio, reproducción y utilidades](docs/panel.png)

## Inicio rápido

Descarga el artefacto de tu sistema de una [ejecución de CI](https://github.com/RemakeLive/Next-Desk/actions/workflows/ci.yml) que haya terminado correctamente. Descomprime el archivo y, en Linux o macOS, extrae también el archivo `tar.gz`. En Windows extrae también `next-desk.zip`. Deja la carpeta `plugins/` junto al ejecutable. En macOS, el paquete universal contiene las arquitecturas Intel y Apple Silicon. Los ejecutables de CI son versiones de prueba sin firma de distribución.

Ejecuta `./next-desk` en Linux o macOS, o `./next-desk.exe` en PowerShell en Windows. Mantén la terminal abierta y visita [el panel local](http://127.0.0.1:5178). El ejecutable incluye la interfaz completa. Solo necesitas Rust y Node.js si vas a compilar el proyecto.

La vista normal dedica toda la pantalla a la cuadrícula. Abre **Ajustes → Panel → Editar panel** para cambiar el título, las columnas y los botones. Pulsa **Aplicar** en el botón y **Guardar** en el panel. Arrastra o usa Alt y las flechas izquierda y derecha para ordenar. Cada página tiene una tecla **Ajustes** que se puede mover y nunca se elimina ni se duplica. Su posición se guarda en `settingsIndex`. Un valor nulo la mantiene al final.

- **Panel** permite añadir botones, navegar por páginas, cambiar el idioma e importar o exportar JSON. La importación abre un borrador. Al cancelar se conserva el diseño anterior.
- **Atajos de teclado** asigna `1234`, `QWER` y `ASDF` a las doce primeras posiciones. **Mostrar teclas** activa las etiquetas. Estas preferencias son locales a cada navegador.
- **Buscar en el panel** o Ctrl+K (⌘K en macOS) localiza páginas y botones sin ejecutar la acción. Al añadir un botón, puedes buscar en ambos idiomas, filtrar por plugin y guardar favoritas. El buscador reconoce términos sin tildes y errores de una letra en palabras largas.
- En edición, **+ Página** crea una página. Para mover un botón entre páginas, cambia su **Ubicación**. También puedes asignar **Abrir carpeta o página** y **Atrás** a la cuadrícula.

![Selector de acciones con búsqueda y favoritos](docs/picker.png)

## Tema y búsqueda

En **Ajustes → Tema** elige Menta, Índigo o Grafito, o ajusta fondo, botones, acento, esquinas y espaciado. Puedes unificar los iconos, reducir el movimiento y compartir el tema como JSON. **Original** restablece el diseño. Cada navegador conserva su elección, también en LAN. WindRust WASM compila los colores y las medidas en el navegador. Se respetan las preferencias de movimiento del sistema.

Busca con `@mixer volumen -silenciar`, `@keyboard "atajo de teclado"` o las iniciales de un título. En el panel también puedes buscar por la aplicación o la combinación guardada. Usa las flechas, Av Pág, Re Pág y Enter.

## Carpetas y pantallas

En la plantilla inicial, **Multimedia** agrupa las teclas de reproducción y volumen. **Sonora**, **Serein** y **Monitor** abren sus pantallas desde la cuadrícula. La tecla **Atrás** vuelve al nivel anterior. También sirven los controles de navegación del navegador. Recargar conserva la carpeta o pantalla abierta.

![Carpeta Multimedia con controles de reproducción, volumen y acceso a plugins](docs/media.png)

En el ordenador, entra en edición con Ctrl+E, con **Ajustes → Editar panel** o con el botón derecho sobre una tecla.

- **Nueva carpeta → Botones** agrupa las teclas seleccionadas en su orden actual. Puedes empezar con la carpeta vacía. Usa el icono de carpeta abierta en la esquina para entrar sin salir del editor y crear otra dentro.
- Arrastra al centro de una carpeta para mover un botón dentro. Suelta sobre el borde para reordenarlo. También puedes elegir la ubicación en el editor del botón.
- **Nueva carpeta → Pantalla** coloca una vista Vue del plugin elegido en la cuadrícula. Puedes personalizar nombre y color. Para pantallas con parámetros usa **Añadir botón** y elige la acción del plugin.
- **Desagrupar y conservar botones** devuelve el contenido al nivel superior cuando hay sitio y la carpeta tiene un único enlace. Eliminar solo el enlace deja la página disponible desde sus pestañas de edición.

Termina con **Guardar**. Los paneles guardados conservan su distribución al actualizar. Puedes importar la [plantilla inicial](plugins/default.json) como borrador desde **Ajustes → Panel**.

### Importar WebDeck v2

En **Importar como borrador**, elige un JSON con `schema_version: 2` y `layout.folders`. Revisa la lista de omisiones antes de abrir el borrador. Se convierten las carpetas, sus enlaces, Ajustes, pantalla completa, recarga, volver, huecos, métricas compatibles, reproducción, silencio de salida, ajustes de volumen de cinco puntos, volumen por aplicación, combinaciones de teclas compatibles y enlaces HTTP(S). Los colores oscuros se adaptan al fondo de la cuadrícula. Los scripts, credenciales y ajustes de red se quedan fuera. Antes de sustituir un panel propio conviene exportarlo.

## Plugins

Desde el equipo, abre **Ajustes → Plugins** para buscar, activar, desactivar, instalar y retirar paquetes web. Prueba [Concentración](examples/focus.ndplugin) con **Instalar archivo**, revisa sus acciones y confirma. Después añade **Sesión de concentración** y elige la duración. Consulta la [guía de plugins](docs/PLUGINS.md) para crear los tuyos.

- **Enviar atajo de teclado** graba o escribe una combinación para la ventana activa del equipo. Admite Ctrl, Alt, Shift y Meta con letras, cifras, F1–F12 y teclas de navegación. En Wayland, autoriza el teclado en el portal de escritorio. X11 requiere `xdotool`, Windows usa SendInput y macOS requiere Accesibilidad.
- **Abrir aplicación** busca programas instalados por nombre o identificador. Usa entradas gráficas XDG y `gtk-launch` en Linux, el menú Inicio en Windows y paquetes de Aplicaciones en macOS. Al pulsar el botón se vuelve a comprobar el identificador en el equipo.
- **Multimedia → Mezclador** ajusta las sesiones de audio con deslizadores, pasos de cinco puntos y silencio. En un panel anterior, añade **Mezclador de aplicaciones** desde **Añadir botón**. También puedes guardar un control individual de volumen o silencio. Reproduce audio al configurar el botón para localizar la aplicación. Linux usa `pactl` en formato JSON y Windows usa las sesiones de Core Audio del dispositivo predeterminado. En macOS se admiten Música y Spotify en ejecución mediante Automatización. El silencio de estos dos reproductores guarda el volumen anterior en memoria y lo pone a cero.

- **Serein** muestra el estado de la llamada, el micrófono y la escucha cuando está activa la bandeja de Serein en Linux con `busctl`. Puedes alternar ambos controles y mostrar la ventana. Las teclas inferiores regulan el sonido general del equipo en Linux, Windows y macOS. Si compartes esta pantalla con un móvil, también podrá reactivar el micrófono de Serein.
- **Sonora** controla la reproducción, filtra la cola y busca canciones, listas, álbumes o artistas. Elige un resultado concreto para reproducir ahora, poner a continuación o añadir a la cola. **Abrir búsqueda guardada** muestra resultados sin iniciar la reproducción. Requiere Sonora en el equipo con el protocolo 2. Puedes indicar un socket alternativo con `SONORA_SOCKET`.
- **Monitor del sistema** muestra las métricas del equipo. También hay botones individuales de CPU, memoria, disco de usuario, datos enviados y recibidos, y reloj. Los totales de red suman las interfaces del equipo, incluidas las virtuales. El espacio de disco se actualiza cada diez segundos. El monitor mantiene dos minutos de historial de CPU, RAM, GPU y VRAM mientras permanece abierto. Los sensores gráficos dependen del controlador. Consulta DRM en Linux, NVIDIA SMI en Linux y Windows, contadores de motores GPU en Windows e IOAccelerator en macOS. Un guion indica que el dato está ausente.
- **OBS Studio** ofrece 14 acciones en el editor. Para habilitarlas, activa el servidor [OBS WebSocket v5](https://github.com/obsproject/obs-websocket/blob/master/docs/generated/protocol.md) y configura `NEXT_DESK_OBS_PORT` en el entorno de Next Desk antes de iniciarlo. Si OBS requiere autenticación, proporciona también `NEXT_DESK_OBS_PASSWORD`. La conexión es local y la contraseña queda fuera del tablero.

**Los móviles vinculados pueden ejecutar todos los botones guardados**, incluidos los atajos y la apertura de aplicaciones. La pantalla completa del mezclador expone las sesiones de audio y permite cambiarlas. Si solo necesitas un nivel fijo, guarda la acción individual y quita la pantalla del mezclador. Revisa las acciones de los paneles que importes antes de guardarlos. Guarda un botón de Sonora con la acción **Abrir reproductor** para dar acceso a toda la página o elige un único comando para limitarlo a lo configurado.

## Compatibilidad

| Sistema anfitrión | Audio y micrófono | Reproducción |
| --- | --- | --- |
| Windows | Core Audio controla los dispositivos multimedia predeterminados. | Teclas multimedia del sistema. |
| Linux | `pactl` con PulseAudio o PipeWire con compatibilidad PulseAudio. | `gdbus` controla el primer reproductor MPRIS de la sesión. |
| macOS | `osascript` ajusta la salida y alterna el nivel de entrada entre cero y el nivel anterior. El dispositivo debe admitir este ajuste. | Spotify o Música, en ese orden si ambos están abiertos. macOS puede solicitar permisos de Automatización. |

En macOS, bajar la entrada a cero no garantiza el silencio físico de un micrófono externo. Next Desk solo restaura un nivel que haya guardado durante la sesión. Si el micrófono ya estaba a cero, ajusta primero la entrada en el sistema.

Los contadores y temporizadores se comparten entre los dispositivos. Los enlaces y la pantalla completa se abren en el navegador que pulsa el botón. Copiar texto necesita permiso y un contexto seguro como localhost.

## Vincular un móvil

1. En [Next Desk en el ordenador](http://127.0.0.1:5178) abre **Ajustes → Red LAN**.
2. Elige la IPv4 privada de la red que comparte el móvil y un puerto libre entre 1024 y 65535. Pulsa **Activar LAN**.
3. Pulsa **Vincular móvil** y escanea el QR. Caduca en 60 segundos y admite un solo uso. Genera otro para cada dispositivo.
4. **Revocar accesos** cierra las sesiones y anula la invitación. **Aplicar cambios** y **Desactivar LAN** también revocan los accesos. Si falla la apertura de un puerto nuevo, se mantiene el anterior.

Los cambios son inmediatos y duran hasta cerrar el proceso. Al arrancar, el servidor escucha únicamente en el equipo local salvo que uses `--lan` para habilitar todas las IPv4 privadas disponibles. Solo el equipo local puede editar, cambiar la LAN y emitir invitaciones. **Usa solo una red de confianza**. El tráfico viaja por HTTP sin cifrar. Evita exponer el puerto a Internet. Los dispositivos vinculados pueden activar botones y leer su contenido, incluido el texto para copiar. Evita guardar secretos.

El servidor conserva el archivo `~/.next-desk/board.json` de la versión anterior, dentro de la carpeta personal del usuario. Puedes cambiar la ruta con `NEXT_DESK_FILE` y el puerto con `PORT`. Inicia una sola instancia por archivo. Los contadores, temporizadores y accesos se pierden al reiniciar. El móvil guarda su acceso en la pestaña durante un máximo de ocho horas.

## Compilar desde el código fuente

Necesitas Node.js 24 o posterior, npm, Rust estable 1.100 o posterior y el enlazador de tu plataforma.

```sh
git clone https://github.com/RemakeLive/Next-Desk.git
cd Next-Desk
npm ci
npm run package
```

El binario con la interfaz integrada y la carpeta de plugins se generan en `target/release/`. Para desarrollo, `npm run dev` compila e inicia Rust y Vite en [127.0.0.1:5173](http://127.0.0.1:5173). Reinicia el comando después de cambiar el código Rust. Para usar la versión de depuración sin Vite, ejecuta `npm run build` y después `npm start` o `npm run lan`.

### Arquitectura

- Vue 3, TypeScript y Vize componen la interfaz. [Remake UI](https://github.com/RemakeLive/remake-ui) aporta botones, campos de texto, pestañas y formularios dinámicos.
- [WindRust](https://github.com/RemakeLive/windrust) genera CSS a partir de clases literales en las plantillas Vue durante la compilación. Las páginas de plugins se compilan bajo demanda en el navegador con Vize y WindRust WASM, usando código de [Stage Engine](https://github.com/RemakeLive/stage-engine).
- [RemakeLive Host](https://github.com/RemakeLive/host-runtime) sirve el panel local con Axum. Cada dirección LAN tiene su propio servidor con permisos limitados. Ambos usan el mismo estado en Rust.
- `server/board.rs` valida el panel antes de guardarlo mediante un archivo temporal. `server/controls/` implementa las acciones permitidas por plataforma. El servidor resuelve los botones por identificador y valida los comandos de plugins con sus manifiestos.
- La fuente Figtree se sirve localmente bajo la [SIL Open Font License](public/OFL.txt).

### Pruebas

```sh
npm run check
npm run build
npm test
npx playwright install chromium
npm run e2e
```

Las pruebas de Rust usan archivos temporales y simulan el audio. Comprueban validación, permisos, vinculación, revocación y persistencia. Playwright abre el servidor real y verifica en Chromium la edición, el guardado, los atajos, el QR con una invitación simulada y el espacio disponible en ocho tamaños de pantalla. También comprueba la carga diferida de WASM, el aislamiento del iframe, una cola simulada de Sonora, el monitor real, el orden de los botones, la importación y el cambio de idioma.
