# De WebDeck a Next Desk

La referencia son los **63 comandos** de [commands.json de WebDeck](https://github.com/Lenochxd/WebDeck/blob/e6820b16a3d3157382eafa3e85ee98b14582faf7/webdeck/commands.json). La tabla cuenta las entradas del catálogo original. Next Desk agrupa algunas operaciones y divide otras en varios botones. Las acciones disponibles dependen de los plugins instalados e incluyen funciones nuevas. El número total de botones no mide la cobertura.

| Grupo original | Entradas | Qué se puede hacer en Next Desk | Diferencias y pendientes |
| --- | ---: | --- | --- |
| WebDeck | 4 | Pantalla completa, recarga, abrir página y abrir ajustes. Hay pestañas de edición, navegación atrás y una tecla Ajustes protegida en cada página. | Agrupación, anidación y pantallas de plugins desde la cuadrícula. Se importa el diseño v2 con revisión de omisiones. Se excluyen credenciales y ajustes del servidor. |
| Indicadores | 5 | CPU, memoria, disco de la carpeta de usuario y tráfico acumulado en botones o en la página del monitor. Incluye historial de CPU, RAM, GPU y VRAM, y tiempo encendido. | GPU y VRAM dependen del controlador. Quedan la selección de otra unidad y selección de unidades de medida por botón. |
| Sistema | 17 | Volumen general, silencio, anterior, siguiente, reproducir o pausar, volumen por aplicación, apertura de programas instalados y enlaces HTTP(S). | El enlace se abre en el dispositivo que lo pulsa. Faltan apertura de directorios, bloqueo, apagado, reinicio, suspensión, hibernación, salvapantallas, reinicio de Explorer, cierre forzado, terminar o reiniciar procesos, Python y batch. |
| Texto | 9 | Copiar texto configurado al portapapeles del navegador si tiene permiso. | Los atajos configurados permiten seleccionar, pegar y cortar. Quedan pendientes la escritura con o sin Enter, el historial, limpieza y reconocimiento de voz. |
| Utilidades | 1 | Selector de color del navegador, lectura HEX y RGB. También se pueden definir colores personalizados por botón. | El cuentagotas depende del navegador. |
| Sonidos | 2 | Los controles multimedia actúan sobre un reproductor existente. | Reproducir y detener clips locales con volumen propio. |
| OBS Studio | 14 | Atajo por nombre y cambio de escena. Iniciar, parar o alternar grabación, transmisión y cámara virtual. Pausar, reanudar o alternar la pausa de la grabación. | Requiere activar la integración en el anfitrión. Se validan los 14 mensajes y se prueba la conexión con un servidor simulado. Falta la prueba en una sesión real de OBS. |
| Spotify | 11 | Control multimedia del sistema y, por separado, búsqueda, reproducción y cola con Sonora. | Sin conexión directa a la API de Spotify. Faltan volumen Premium, reproducir por identificador de canción o lista, me gusta, guardar álbum, añadir, quitar o alternar canción en lista y seguir, dejar de seguir o alternar seguimiento de artista. |

## Panel y extensiones

- La cuadrícula admite 16 páginas, hasta 32 botones por página y de dos a ocho columnas de escritorio. Permite huecos, símbolos, duplicación, orden por arrastre o teclado y traslado entre páginas. La portada ocupa la primera posición. Las carpetas reutilizan las páginas y permiten agrupar, arrastrar y desagrupar botones.
- Los botones de reloj, contador y temporizador conviven con acciones nativas. Los nombres que escribe el usuario se conservan al cambiar el idioma.
- Una copia JSON de Next Desk se abre como borrador. Se admiten paneles anteriores con solo `title` y `pads`. Quedan pendientes perfiles simultáneos, historial de versiones, fondos e imágenes subidas por el usuario.
- Los [plugins incluidos](PLUGINS.md) pueden registrar comandos, esquemas, traducciones y una página Vue. El anfitrión admite recarga en caliente de directorios de confianza. La web permite instalar interfaces locales, activar y desactivar plugins y desinstalar los paquetes añadidos. El gestor de actualizaciones y las dependencias entre plugins siguen pendientes.

## Otras funciones de la variante v2

La variante v2 del fork amplía ese inventario. Las prioridades para otra iteración son permisos y revocación por dispositivo, transporte cifrado en LAN y permisos distintos para leer métricas, controlar el sonido y emitir en OBS. Hoy el QR da acceso al conjunto de botones guardados. Ocultar una página de la navegación no limita el acceso.

Las automatizaciones, solicitudes HTTP configurables, control de ventanas, ejecución de scripts y gestión del cortafuegos quedan fuera de esta versión. Antes de habilitar operaciones sensibles conviene separar las acciones exclusivas del equipo de las que puede activar cada móvil y probar la revocación mientras hay solicitudes en curso.
