# Next Desk

Controla el sonido y la reproducción del ordenador, lleva la cuenta de eventos o inicia un temporizador con el teclado, una pantalla táctil o un móvil vinculado. Organiza hasta 16 páginas con 32 botones cada una y abre plugins que aprovechan toda la pantalla.

[Comparativa con WebDeck](docs/PARITY.md) · [Crear un plugin Vue](docs/PLUGINS.md)

![Next Desk con botones de audio, reproducción y utilidades](docs/panel.png)

## Inicio rápido

Descarga el artefacto de tu sistema de una [ejecución de CI](https://github.com/RemakeLive/Next-Desk/actions/workflows/ci.yml) que haya terminado correctamente. Descomprime el archivo y, en Linux o macOS, extrae también el archivo `tar.gz`. En macOS, el paquete universal contiene las arquitecturas Intel y Apple Silicon. Los ejecutables de CI son versiones de prueba sin firma de distribución.

Ejecuta `./next-desk` en Linux o macOS, o `./next-desk.exe` en PowerShell en Windows. Mantén la terminal abierta y visita [el panel local](http://127.0.0.1:5178). El ejecutable incluye la interfaz completa. Solo necesitas Rust y Node.js si vas a compilar el proyecto.

Pulsa **Editar panel** para cambiar el título y elige un botón para configurar su nombre, color, posición y acción. Pulsa **Aplicar** en el botón y **Guardar** en el panel. Arrastra para ordenar o usa Alt y las flechas izquierda y derecha. Los atajos `1234`, `QWER` y `ASDF` activan los primeros doce botones de la página visible. Puedes desactivarlos en el pie del panel.

Con **+ Página** puedes crear pestañas. Para mover un botón entre páginas, cambia su **Ubicación**. Para navegar con la propia cuadrícula, asigna las acciones **Abrir página** y **Atrás**. En **Ajustes** puedes cambiar entre español e inglés, exportar el panel e importar un JSON de Next Desk como borrador.

## Plugins

- **Sonora** se abre con la nota musical. Permite controlar la reproducción, ver la cola y buscar canciones, listas, álbumes o artistas. Requiere Sonora en el equipo con el protocolo 2. Puedes indicar un socket alternativo con `SONORA_SOCKET`.
- **Monitor del sistema** se abre desde Ajustes. También hay botones individuales de CPU, memoria, disco de usuario, datos enviados y recibidos, y reloj. Los totales de red suman las interfaces del equipo, incluidas las virtuales. El espacio de disco se actualiza cada diez segundos.
- **OBS Studio** ofrece 14 acciones en el editor. Para habilitarlas, activa el servidor [OBS WebSocket v5](https://github.com/obsproject/obs-websocket/blob/master/docs/generated/protocol.md) y configura `NEXT_DESK_OBS_PORT` en el entorno de Next Desk antes de iniciarlo. Si OBS requiere autenticación, proporciona también `NEXT_DESK_OBS_PASSWORD`. La conexión es local y la contraseña queda fuera del tablero.

**Los móviles vinculados pueden ejecutar todos los botones guardados**, incluso iniciar una transmisión si añades ese comando. Guarda un botón de Sonora con la acción **Abrir reproductor** para dar acceso a toda la página o elige un único comando para limitarlo a lo configurado.

## Compatibilidad

| Sistema anfitrión | Audio y micrófono | Reproducción |
| --- | --- | --- |
| Windows | Core Audio controla los dispositivos multimedia predeterminados. | Teclas multimedia del sistema. |
| Linux | `pactl` con PulseAudio o PipeWire con compatibilidad PulseAudio. | `gdbus` controla el primer reproductor MPRIS de la sesión. |
| macOS | `osascript` ajusta la salida y alterna el nivel de entrada entre cero y el nivel anterior. El dispositivo debe admitir este ajuste. | Spotify o Música, en ese orden si ambos están abiertos. macOS puede solicitar permisos de Automatización. |

En macOS, bajar la entrada a cero no garantiza el silencio físico de un micrófono externo. Next Desk solo restaura un nivel que haya guardado durante la sesión. Si el micrófono ya estaba a cero, ajusta primero la entrada en el sistema.

Los contadores y temporizadores se comparten entre los dispositivos. Los enlaces y la pantalla completa se abren en el navegador que pulsa el botón. Copiar texto necesita permiso y un contexto seguro como localhost.

## Vincular un móvil

1. Detén el servidor con Ctrl+C e inicia `./next-desk --lan` o `./next-desk.exe --lan` en Windows.
2. Abre [Next Desk en el ordenador](http://127.0.0.1:5178) y pulsa **Vincular móvil**.
3. Escanea el QR de la interfaz que comparte el móvil. El código caduca en 60 segundos y admite un solo uso. Genera otro para cada dispositivo.
4. Para cerrar las sesiones y anular el QR, pulsa **Revocar accesos** en el ordenador.

El servidor escucha en la interfaz local por defecto. El modo LAN añade las direcciones IPv4 privadas disponibles. La edición y la emisión de invitaciones quedan reservadas al servidor local. **Usa solo una red de confianza**. El tráfico viaja por HTTP sin cifrar. Evita exponer el puerto a Internet. Los dispositivos vinculados pueden activar botones y leer su contenido, incluido el texto para copiar. Evita guardar secretos.

El servidor conserva el archivo `~/.next-desk/board.json` de la versión anterior, dentro de la carpeta personal del usuario. Puedes cambiar la ruta con `NEXT_DESK_FILE` y el puerto con `PORT`. Inicia una sola instancia por archivo. Los contadores, temporizadores y accesos se pierden al reiniciar. El móvil guarda su acceso en la pestaña durante un máximo de ocho horas.

## Compilar desde el código fuente

Necesitas Node.js 24 o posterior, npm, Rust estable 1.100 o posterior y el enlazador de tu plataforma.

```sh
git clone https://github.com/RemakeLive/Next-Desk.git
cd Next-Desk
npm ci
npm run package
```

El binario con la interfaz integrada se genera en `target/release/`. Para desarrollo, `npm run dev` compila e inicia Rust y Vite en [127.0.0.1:5173](http://127.0.0.1:5173). Reinicia el comando después de cambiar el código Rust. Para usar la versión de depuración sin Vite, ejecuta `npm run build` y después `npm start` o `npm run lan`.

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
