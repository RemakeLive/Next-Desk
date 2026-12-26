# Next Desk

Un panel de hasta doce botones para controlar el sonido y la reproducción del ordenador, llevar la cuenta de eventos o iniciar un temporizador desde el teclado, la pantalla táctil o un móvil vinculado.

![Next Desk con botones de audio, reproducción y utilidades](docs/panel.png)

## Primer inicio

Instala Node.js 24 o posterior y ejecuta estos comandos en el equipo que quieres controlar.

```sh
git clone https://github.com/RemakeLive/Next-Desk.git
cd Next-Desk
npm ci
npm run build
npm start
```

Abre [el panel local](http://127.0.0.1:5178). Pulsa **Editar panel** para cambiar el título y elige un botón para configurar su nombre, color, posición y acción. Pulsa **Aplicar** en el botón y **Guardar** en el panel. Puedes desactivar los atajos `1234`, `QWER` y `ASDF` en el pie del panel.

| Acción | Dónde se ejecuta |
| --- | --- |
| Micrófono, silencio y volumen | En el equipo Linux con `pactl` y PulseAudio o PipeWire con compatibilidad PulseAudio. |
| Anterior, reproducción y siguiente | En el primer reproductor MPRIS que detecta `gdbus` en la sesión de Linux. |
| Contadores y temporizadores | En el servidor. Todos los dispositivos ven los mismos valores. |
| Enlaces y pantalla completa | En el navegador que pulsa el botón. |
| Copiar texto | En el navegador que pulsa el botón. Requiere permiso y un contexto seguro, como localhost. |

## Vincular un móvil

1. Detén el servidor local con Ctrl+C e inicia `npm run lan` en el mismo directorio.
2. Abre [Next Desk en el ordenador](http://127.0.0.1:5178) y pulsa **Vincular móvil**.
3. Desde la misma red privada, escanea el QR de la interfaz que comparte el móvil. El código caduca en 60 segundos y admite un solo uso. Genera otro para cada dispositivo.
4. Para cerrar todas las sesiones y anular el QR, pulsa **Revocar accesos** en el ordenador.

El servidor escucha en la interfaz local por defecto. El modo LAN escucha en todas las interfaces IPv4 si detecta una dirección privada. **Usa solo una red de confianza**. El tráfico viaja por HTTP sin cifrar. Evita exponer el puerto a Internet. Los dispositivos vinculados pueden activar botones y leer su contenido, incluido el texto para copiar. Evita guardar secretos. La edición y la emisión de invitaciones están reservadas al navegador local.

La configuración se guarda en `~/.next-desk/board.json`. Puedes cambiar la ruta con `NEXT_DESK_FILE` y el puerto con `PORT`. Los contadores, temporizadores y accesos se pierden al reiniciar el servidor. El móvil guarda su acceso en la pestaña durante un máximo de ocho horas.

## Desarrollo

```sh
npm run dev
```

Vite sirve el panel y la API en localhost. El modo de desarrollo comparte el archivo de configuración con el servidor normal salvo que definas `NEXT_DESK_FILE`. Inicia una sola instancia por archivo.

- Vue 3 y TypeScript componen la interfaz. Vize compila los componentes y comprueba sus tipos.
- [Remake UI](https://github.com/RemakeLive/remake-ui) aporta los botones y campos de texto.
- [WindRust](https://github.com/RemakeLive/windrust) genera CSS a partir de las clases literales de las plantillas Vue durante el desarrollo y la compilación. El compilador WASM se ejecuta en Node.
- El servidor de Node comparte el modelo de validación de `src/deck.ts` con el cliente. Las acciones del sistema se limitan a operaciones predefinidas en `server/controls.ts`.
- La fuente Figtree se sirve localmente bajo la [SIL Open Font License](public/OFL.txt).

### Pruebas

```sh
npm run check
npm test
npm run build
npx playwright install chromium
npm run e2e
```

Las pruebas usan archivos temporales, simulan las acciones de sonido y verifican en Chromium la edición, el guardado, los atajos, la adaptación a pantallas pequeñas y la presentación del QR. La API prueba la vinculación y la revocación con direcciones de bucle local.
