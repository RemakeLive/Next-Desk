# Guía del panel

[English](../GUIDE.md) · [Español](../es/GUIDE.md) · [Deutsch](../de/GUIDE.md) · [Français](../fr/GUIDE.md) · [Italiano](../it/GUIDE.md) · [Português (Brasil)](../pt-BR/GUIDE.md) · [日本語](../ja/GUIDE.md) · [简体中文](../zh-CN/GUIDE.md)

[Inicio](../../README.md) · [Crear un plugin](PLUGINS.md) · [Grabar la demo](../DEMO.md)

## Primeros pasos

Abre Next Desk en tu ordenador y visita [el panel local](http://127.0.0.1:5178/). Si aún no tienes el programa, descarga el paquete de tu sistema desde una [ejecución correcta](https://github.com/RemakeLive/Next-Desk/actions/workflows/ci.yml). Extrae ambos archivos comprimidos y conserva la carpeta `plugins` junto al ejecutable.

[Tablero inicial con controles de audio, carpetas y herramientas](https://remakelive.github.io/Next-Desk/es/demo.html?scene=board)

Pulsa **Ajustes → Panel → Idioma**. Puedes usar español, inglés, alemán, francés, italiano, portugués de Brasil, japonés y chino simplificado. El navegador guarda tu elección. Los títulos de la plantilla cambian de idioma y los nombres personalizados se conservan. Puedes tener el móvil en un idioma y el ordenador en otro.

[Idioma y preferencias del panel](https://remakelive.github.io/Next-Desk/es/demo.html?scene=settings)

Para practicar sin enviar órdenes al equipo, pulsa **Contador**. La flecha circular lo devuelve a cero. Entra en **Multimedia** para ver el contenido de una carpeta. Las pequeñas flechas diagonales identifican pantallas completas. **Atrás** te devuelve al panel.

## Encontrar o añadir una acción

**Ajustes → Panel → Buscar en el panel** localiza botones y páginas. En un teclado usa Ctrl+K o ⌘K. Al elegir un resultado se muestra su ubicación sin ejecutarlo. **Añadir botón** usa el mismo buscador con todas las acciones disponibles para crear un botón.

| Vista | Para qué sirve |
| --- | --- |
| Todas | Buscar en tu idioma, español o inglés, por nombre, campo o comando. |
| Favoritas | Recuperar acciones que hayas marcado con la estrella. |
| Recientes | Volver a las últimas ocho selecciones de este navegador. |
| Plugins | Elegir un grupo, ver el número de coincidencias y filtrar por acción. La flecha devuelve a la lista de plugins. |

El campo de búsqueda funciona como un cuadro combinado. Las flechas recorren los resultados. Av Pág y Re Pág avanzan o retroceden seis posiciones. Enter selecciona la opción resaltada. Escape limpia el texto y, si el campo está vacío, vuelve al directorio de plugins o cierra el diálogo. En el móvil toca el campo cuando necesites el teclado.

| Escribe | Qué encontrarás |
| --- | --- |
| `micrfono` | Acciones de micrófono aunque falten una letra y la tilde. |
| `@obs grabacion -pausar` | Grabación en OBS, excluyendo los títulos que contienen «pausar». |
| `@keyboard "atajo de teclado"` | Una frase concreta dentro del plugin de teclado. |
| `@mixer volumen` | Controles individuales de las aplicaciones de audio. |

En **Buscar y reproducir** de Sonora, escribe al menos dos caracteres. Pulsa un resultado o elige con Enter para completar el título y el artista. También puedes guardar una búsqueda libre. El botón guarda la consulta y el resultado puede variar. El editor no inicia la reproducción.

Pulsa el micrófono para dictar una búsqueda. Sonora muestra resultados sin iniciar la reproducción. En el editor, el dictado rellena el campo de búsqueda. El navegador puede usar un servicio de voz en línea. En LAN por HTTP o si el reconocimiento no está disponible, usa el micrófono del teclado o escribe.

[Directorio móvil de plugins](https://remakelive.github.io/Next-Desk/es/demo.html?scene=plugins) · [Filtro de acciones de grabación en OBS](https://remakelive.github.io/Next-Desk/es/demo.html?scene=search)

## Editar en el móvil

Crea páginas en el nivel de Inicio. Si hay varias, usa las flechas o toca el nombre para elegir una. Desliza a la izquierda para avanzar y a la derecha para retroceder. También puedes usar ←/→, Re Pág/Av Pág, desplazamiento horizontal o Mayús + rueda. Dentro de una carpeta puedes crear subcarpetas.

En una carpeta o un plugin, pulsa **Esc** o desliza horizontalmente en cualquiera de los dos sentidos para volver un nivel. Empieza lejos de los bordes. En **Ajustes → Panel** puedes ocultar el botón Atrás automático en este dispositivo. Se muestra por defecto y reaparece si desactivas los gestos. En el editor, abre **Posición** y toca una casilla para mover el botón. El engranaje marca la casilla de Ajustes.

En el equipo abre **Ajustes → Panel → Editar panel**. Usa el menú contextual de un botón para editarlo directamente. Arrastra para reordenar o usa Alt y las flechas. Los cambios se conservan al pulsar **Guardar**. La X de la barra superior cancela el borrador completo.

En pantallas estrechas, selecciona la página por nombre y número. Los iconos de carpeta y lista añaden carpetas y páginas. El control de deslizadores muestra columnas, orden y eliminación de páginas. La portada no se elimina. En el escritorio, hasta tres páginas se muestran en pestañas y las colecciones más largas pasan al selector. El móvil vinculado por LAN solo puede navegar y usar sus preferencias locales.

El botón **Ajustes** puede cambiar de posición y siempre se conserva. Las teclas `1234`, `QWER` y `ASDF` activan las primeras doce posiciones si habilitas los atajos locales. El plugin **Enviar atajo de teclado** envía una combinación al equipo.

El editor usa la carpeta actual o la portada. En **Configuración**, busca una aplicación o sesión de audio y elige un resultado. En **Apariencia**, elige el color, escribe un símbolo, sube una imagen o pega una URL HTTPS y pulsa la flecha para importarla. La galería permite reutilizar iconos. Se admiten PNG, JPEG y WebP de hasta 5 MiB. Si el sitio bloquea la descarga, sube el archivo. La copia JSON incluye los iconos guardados.

[Editor con opciones de página](https://remakelive.github.io/Next-Desk/es/demo.html?scene=editor) · [Editor del tema Índigo](https://remakelive.github.io/Next-Desk/es/demo.html?scene=theme)

## Personalización

En **Ajustes → Tema** elige Menta, Índigo o Grafito, o ajusta fondo, botones, acento, esquinas y espaciado. Puedes unificar los iconos, reducir el movimiento y compartir el tema como JSON. **Original** restablece el diseño. Cada navegador conserva su elección, también en LAN. WindRust WASM compila los colores y las medidas en el navegador. Se respetan las preferencias de movimiento del sistema.

## Carpetas y pantallas

En la plantilla inicial, **Multimedia** agrupa las teclas de reproducción y volumen. **Sonora**, **Serein** y **Monitor** abren sus pantallas desde la cuadrícula. La tecla **Atrás** vuelve al nivel anterior. También sirven los controles de navegación del navegador. Recargar conserva la carpeta o pantalla abierta.

[Carpeta Multimedia con controles de reproducción, volumen y acceso a plugins](https://remakelive.github.io/Next-Desk/es/demo.html?scene=media)

En el ordenador, entra en edición con Ctrl+E, con **Ajustes → Panel → Editar panel** o con el botón derecho sobre una tecla.

- **Nueva carpeta → Botones** agrupa las teclas seleccionadas en su orden actual. Puedes empezar con la carpeta vacía. Usa el icono de carpeta abierta en la esquina para entrar sin salir del editor y crear otra dentro.
- Arrastra al centro de una carpeta para mover un botón dentro. Suelta sobre el borde para reordenarlo.
- **Nueva carpeta → Pantalla** coloca una vista Vue del plugin elegido en la cuadrícula. Puedes personalizar nombre y color. Para pantallas con parámetros usa **Añadir botón** y elige la acción del plugin.
- **Desagrupar y conservar botones** devuelve el contenido al nivel superior cuando hay sitio y la carpeta tiene un único enlace. Eliminar solo el enlace deja la página disponible desde el selector de páginas o las pestañas de edición.

Termina con **Guardar**. Los paneles guardados conservan su distribución al actualizar. Puedes importar la [plantilla inicial](../../plugins/default.json) como borrador desde **Ajustes → Panel**.

### Importar WebDeck v2

En **Importar como borrador**, elige un JSON con `schema_version: 2` y `layout.folders`. Revisa la lista de omisiones antes de abrir el borrador. Se convierten las carpetas, sus enlaces, Ajustes, pantalla completa, recarga, volver, huecos, métricas compatibles, reproducción, silencio de salida, ajustes de volumen de cinco puntos, volumen por aplicación, combinaciones de teclas compatibles y enlaces HTTP(S). Los colores oscuros se adaptan al fondo de la cuadrícula. Los scripts, credenciales y ajustes de red se quedan fuera. Antes de sustituir un panel propio conviene exportarlo.

## Plugins

Desde el equipo, abre **Ajustes → Plugins** para buscar, activar, desactivar, instalar y retirar paquetes web. Prueba [Concentración](../../examples/focus.ndplugin) con **Instalar archivo**, revisa sus acciones y confirma. Después añade **Sesión de concentración** y elige la duración. Consulta la [guía de plugins](PLUGINS.md) para crear los tuyos.

- **Enviar atajo de teclado** graba o escribe una combinación para la ventana activa del equipo. Admite Ctrl, Alt, Shift y Meta con letras, cifras, F1–F12 y teclas de navegación. En Wayland, autoriza el teclado en el portal de escritorio. X11 requiere `xdotool`, Windows usa SendInput y macOS requiere Accesibilidad.
- **Abrir aplicación** busca programas instalados por nombre o identificador. Usa entradas gráficas XDG y `gtk-launch` en Linux, el menú Inicio en Windows y paquetes de Aplicaciones en macOS. Al pulsar el botón se vuelve a comprobar el identificador en el equipo.
- **Multimedia → Mezclador** ajusta las sesiones de audio con deslizadores, pasos de cinco puntos y silencio. En un panel anterior, añade **Mezclador de aplicaciones** desde **Añadir botón**. También puedes guardar un control individual de volumen o silencio. Reproduce audio al configurar el botón para localizar la aplicación. Linux usa `pactl` en formato JSON y Windows usa las sesiones de Core Audio del dispositivo predeterminado. En macOS se admiten Música y Spotify en ejecución mediante Automatización. El silencio de estos dos reproductores guarda el volumen anterior en memoria y lo pone a cero.

- **Serein** muestra el estado de la llamada, el micrófono y la escucha cuando está activa la bandeja de Serein en Linux con `busctl`. Puedes alternar ambos controles y mostrar la ventana. Las teclas inferiores regulan el sonido general del equipo en Linux, Windows y macOS. Si compartes esta pantalla con un móvil, también podrá reactivar el micrófono de Serein.
- **Sonora** controla la reproducción, filtra la cola y busca canciones, listas, álbumes o artistas. Elige un resultado concreto para reproducir ahora, poner a continuación o añadir a la cola. **Abrir búsqueda guardada** muestra resultados sin iniciar la reproducción. Requiere Sonora en el equipo con el protocolo 2. Puedes indicar un socket alternativo con `SONORA_SOCKET`.
- **Monitor del sistema** muestra las métricas del equipo. También hay botones individuales de CPU, memoria, disco de usuario, datos enviados y recibidos, y reloj. Los totales de red suman las interfaces del equipo, incluidas las virtuales. El espacio de disco se actualiza cada diez segundos. El monitor mantiene dos minutos de historial de CPU, RAM, GPU y VRAM mientras permanece abierto. Los sensores gráficos dependen del controlador. Consulta DRM en Linux, NVIDIA SMI en Linux y Windows, contadores de motores GPU en Windows e IOAccelerator en macOS. Un guion indica que el dato está ausente.
- **OBS Studio** ofrece 14 acciones en el editor. Para habilitarlas, activa el servidor [OBS WebSocket v5](https://github.com/obsproject/obs-websocket/blob/master/docs/generated/protocol.md) y configura `NEXT_DESK_OBS_PORT` en el entorno de Next Desk antes de iniciarlo. Si OBS requiere autenticación, proporciona también `NEXT_DESK_OBS_PASSWORD`. La conexión es local y la contraseña queda fuera del tablero.

**Los móviles vinculados pueden ejecutar todos los botones guardados**, incluidos los atajos y la apertura de aplicaciones. La pantalla completa del mezclador expone las sesiones de audio y permite cambiarlas. Si solo necesitas un nivel fijo, guarda la acción individual y quita la pantalla del mezclador. Revisa las acciones de los paneles que importes antes de guardarlos. Guarda un botón de Sonora con la acción **Abrir reproductor** para dar acceso a toda la página o elige un único comando para limitarlo a lo configurado.

[Mezclador con sesiones simuladas](https://remakelive.github.io/Next-Desk/es/demo.html?scene=mixer)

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
