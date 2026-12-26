# Next Desk

Un panel de botones que se ejecuta en tu ordenador. Controla aplicaciones, sonido y OBS desde un navegador o un móvil vinculado. Cada carpeta puede agrupar botones o abrir una interfaz Vue a pantalla completa.

**[Ver la demo en MP4](https://github.com/RemakeLive/Next-Desk/raw/refs/heads/main/docs/demo/next-desk.mp4)** · [Guía del panel](docs/GUIDE.md) · [Crear un plugin](docs/PLUGINS.md) · [Grabar con Playwright](docs/DEMO.md)

![Panel principal con sus botones y carpetas](docs/demo/board.png)

## Abrir el panel

1. Elige una [ejecución correcta de CI](https://github.com/RemakeLive/Next-Desk/actions/workflows/ci.yml) y descarga el artefacto de tu plataforma. Extrae también el ZIP o TAR.GZ interior. Conserva la carpeta `plugins/` junto al ejecutable. Los paquetes de prueba se distribuyen sin firma.
2. Ejecuta `./next-desk` en Linux o macOS, o `./next-desk.exe` en PowerShell en Windows. Deja la terminal abierta.
3. Abre [Next Desk en este equipo](http://127.0.0.1:5178). En **Ajustes → Panel → Añadir botón** elige una acción, pulsa **Aplicar** y termina con **Guardar**.

¿Prefieres compilarlo? Sigue la [guía de desarrollo](docs/DEVELOPMENT.md). El [manual con búsqueda local](docs/DEVELOPMENT.md#sitio-de-las-guías) reúne el uso del panel y la creación de plugins.

En **Ajustes → Panel → Idioma** puedes elegir español, inglés, alemán, francés, italiano, portugués de Brasil, japonés o chino simplificado. Los nombres personalizados se conservan.

## Probarlo en un minuto

| Quiero… | Dónde hacerlo |
| --- | --- |
| Ajustar solo una aplicación | Abre **Multimedia → Mezclador** con audio en reproducción. En macOS se admiten Música y Spotify. |
| Enviar una combinación | Añade **Enviar atajo de teclado**, pulsa **Grabar** y configura las teclas. Se envían a la ventana activa del equipo. |
| Abrir un programa | Añade **Abrir aplicación** y busca una de las aplicaciones instaladas. |
| Encontrar un botón | Usa Ctrl+K o ⌘K. Para crear uno, prueba la búsqueda `@obs grabacion` en **Añadir botón**. |
| Ver el estado del equipo | Abre **Monitor** o añade botones de CPU, GPU, memoria, disco y red. Algunos sensores dependen del controlador. |
| Personalizar el móvil | En **Ajustes → Tema** modifica la paleta y el espaciado. Cada navegador conserva sus propias preferencias. |
| Instalar una pantalla | Descarga [Concentración](examples/focus.ndplugin), abre **Ajustes → Plugins → Instalar archivo** y confirma. Añade **Sesión de concentración** al panel. |

<p>
  <img src="docs/demo/plugins.png" width="30%" alt="Buscar por plugin en el móvil">
  <img src="docs/demo/search.png" width="30%" alt="Buscar acciones de grabación en OBS">
  <img src="docs/demo/theme.png" width="30%" alt="Personalizar botones y colores">
</p>

## Antes de vincular un móvil

El servidor empieza en modo local. En **Ajustes → Red LAN** elige una dirección privada de tu red y activa la vinculación. El QR caduca en un minuto. **Usa una red de confianza**. La conexión utiliza HTTP sin cifrar y los móviles vinculados pueden ejecutar todos los botones guardados, incluso los que envían teclas o inician transmisiones.

[Conexión y revocación](docs/GUIDE.md#vincular-un-móvil) · [Compatibilidad](docs/GUIDE.md#compatibilidad) · [Importación de WebDeck y funciones pendientes](docs/PARITY.md)
