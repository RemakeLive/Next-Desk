# Grabar la demo con Playwright

[Ver el vídeo](demo/next-desk.mp4) · [Guion automatizado](../scripts/demo.mjs) · [Diseño de la presentación](../scripts/demo.html)

La demo recorre siete escenas con rótulos en español. Playwright maneja Chromium, graba la interfaz compilada y captura los estados de la guía. FFmpeg convierte el vídeo WebM en un MP4 H.264 de 1440 × 900 sin pista de audio. La duración depende del equipo.

## Primera grabación

Usa las [herramientas de compilación](DEVELOPMENT.md) e instala FFmpeg con soporte para `libx264`. Desde la raíz del repositorio ejecuta estos comandos.

```sh
npm ci
npx playwright install chromium
ffmpeg -version
npm run demo
```

En un entorno Linux sin dependencias de navegador, `npx playwright install --with-deps chromium` instala también las bibliotecas necesarias. El proceso puede pedir permisos de administrador. El comando de grabación construye la aplicación de producción, arranca Rust en un puerto local libre y cierra el proceso al terminar. Puedes mantener tu panel habitual abierto.

Si ya compilaste la aplicación y solo cambiaste el guion o los rótulos, ejecuta `node scripts/demo.mjs`. Después de editar componentes Vue, Rust o los estilos, vuelve a ejecutar `npm run demo`.

## Qué se graba

| Escena | Interacción | Archivo de la guía |
| --- | --- | --- |
| 1. Tu panel de control | Abrir la carpeta Multimedia. | [Panel](demo/board.png) y [carpeta](demo/media.png) |
| 2. Audio por aplicación | Subir una salida cinco puntos y silenciar otra. | [Mezclador](demo/mixer.png) |
| 3. Busca desde el móvil | Abrir Plugins, elegir OBS Studio y escribir «grabacion». | [Plugins](demo/plugins.png) y [búsqueda](demo/search.png) |
| 4. Guarda tus favoritas | Marcar una acción, abrirla desde Favoritas y cancelar el borrador. | Solo vídeo |
| 5. Elige tu idioma | Cambiar a japonés, francés y español sin recargar. | [Ajustes](demo/settings.png) |
| 6. Personaliza el tema | Elegir Índigo en el navegador temporal. | [Tema](demo/theme.png) |
| 7. Organiza tus páginas | Cambiar de página y desplegar las opciones de diseño. | [Editor](demo/editor.png) |

Se usa un tablero temporal y un perfil de Chromium nuevo. Las sesiones de sonido son ficticias. El guion intercepta los comandos del mezclador, deja pasar las consultas locales necesarias para la interfaz y bloquea el resto de las API y el tráfico externo. No se conecta a OBS ni se muestran aplicaciones personales o códigos de vinculación.

## Adaptar el recorrido

- Cambia el texto de cada llamada a `chapter` en el guion. Su último argumento alterna entre el panel de escritorio de 820 × 600 y la vista estrecha de 356 × 768. La vista estrecha usa el ancho de un teléfono en Chromium.
- Localiza los controles mediante su rol y nombre accesible. `click` mueve el indicador al control, pulsa y da tiempo para ver el cambio. Para acciones dentro de un plugin usa el localizador `panel` del segundo iframe.
- Usa `shot` después de comprobar el estado de destino. Si añades una captura, incluye su nombre en la lista de archivos que se copian a `docs/demo/`. Si cambias el número de escenas, actualiza también el máximo de la barra de progreso y el total del rótulo.
- Las capturas y el MP4 se reemplazan después de la conversión. Revisa los cambios con `git status --short docs/demo` antes de publicarlos.

La exportación descarta los fotogramas blancos de arranque y los destellos grises de Chromium al tomar capturas. Si cambias el fondo oscuro de la presentación por uno claro, ajusta el filtro `blackframe` y el umbral de `metadata` en el paso de FFmpeg.

## Comprobar el resultado

Abre [el MP4](demo/next-desk.mp4) y comprueba que se leen los textos, el cursor sigue cada pulsación y la grabación llega a la escena final. Para revisar el formato y la duración, usa el comando siguiente.

```sh
ffprobe -v error -show_entries stream=codec_name,width,height:format=duration,size docs/demo/next-desk.mp4
```

Si falta Chromium, vuelve a instalarlo con la versión local de Playwright. Si aparece `Unknown encoder 'libx264'`, usa una distribución de FFmpeg que incluya ese codificador. Si un control cambió de nombre, revisa el último título de escena impreso por el guion y actualiza el localizador correspondiente. La comprobación de diseño se ejecuta con `npm run e2e -- -g "mobile editor"` después de compilar.
