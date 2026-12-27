# Crear un plugin para Next Desk

[English](../PLUGINS.md) · [Español](../es/PLUGINS.md) · [Deutsch](../de/PLUGINS.md) · [Français](../fr/PLUGINS.md) · [Italiano](../it/PLUGINS.md) · [Português (Brasil)](../pt-BR/PLUGINS.md) · [日本語](../ja/PLUGINS.md) · [简体中文](../zh-CN/PLUGINS.md)

Un plugin puede registrar comandos para los botones, una página que sustituye a la cuadrícula o ambas cosas. El botón **Atrás** pertenece al anfitrión, así que se puede volver incluso si el componente falla al compilar. La tecla Escape también cierra la página.

| Ejemplo | Interfaz | Límite del anfitrión |
| --- | --- | --- |
| [Sonora](../../plugins/sonora/) | Reproductor, búsqueda, cola y búsquedas guardadas. | [Adaptador de protocolo 2](../../server/sonora.rs) sobre socket Unix o canal con nombre de Windows. Hasta 100 entradas próximas y 40 resultados de búsqueda. El servidor conserva el enlace y acepta un identificador temporal durante un máximo de diez minutos para actuar sobre el resultado exacto. |
| [Serein](../../plugins/serein/) | Micrófono, escucha, estado de voz y volumen del equipo. | [Bandeja de Linux](../../server/serein.rs) y operaciones nativas de audio declaradas en el manifiesto. |
| [Monitor](../../plugins/monitor/) | Historial de CPU, memoria, disco, tráfico acumulado y tiempo encendido. | Una lectura interna de métricas agregadas, sin nombres de procesos ni rutas. |
| [OBS Studio](../../plugins/obs/) | Catorce comandos y campos específicos para escena y atajo. | [Cliente de OBS](../../server/obs.rs) conectado a la interfaz de bucle local. Solo se aceptan los comandos de los botones guardados. |

[Página de Sonora con una cola simulada](https://remakelive.github.io/Next-Desk/es/demo.html?scene=sonora)

## Instalación desde el navegador

En **Ajustes → Plugins → Instalar archivo** selecciona un manifiesto JSON, o selecciona juntos `manifest.json` y `Panel.vue`. También puedes distribuir ambos como JSON en un archivo `.ndplugin` con las propiedades `manifest` y `panel` (texto Vue). El [ejemplo de concentración](../../examples/focus.ndplugin) incluye un esquema de minutos y una pantalla con pausa. El temporizador de este ejemplo vive mientras la pantalla está abierta.

El instalador compila el componente antes de pedir confirmación. Instala solo código de confianza. La web acepta `view`, `blank`, `counter`, `clock`, `timer`, las métricas de la tabla del monitor y `monitor.read`. Las capacidades de teclado, lanzamiento de programas, mezclador, OBS y otros controles nativos requieren instalar el manifiesto en el directorio del anfitrión. No se descargan ejecutables.

El servidor guarda las instalaciones y los plugins desactivados junto al panel en `board.json.plugins.json`. Se admiten 64 paquetes, 256 KiB por manifiesto, 512 KiB por componente y 8 MiB en total. Los identificadores deben ser únicos. Al desactivar o eliminar un plugin, se comprueban todas las carpetas guardadas. El catálogo activo se conserva si falta una acción. Los móviles vinculados no pueden cambiar el catálogo.

## Registrar una extensión

[Rust](../../server/plugins.rs) descubre las carpetas de plugins junto al ejecutable. Puedes definir otra raíz mediante `NEXT_DESK_PLUGINS`. El archivo opcional `default.json` en esa raíz define la cuadrícula inicial cuando aún no existe un panel guardado. Con una raíz vacía, el panel solo contiene la tecla protegida de Ajustes. El JSON del panel guarda referencias a acciones y parámetros.

1. Coloca este manifiesto en `plugins/demo/manifest.json`. Usa identificadores únicos. Una acción con `handler: "view"` abre la página del plugin con la configuración del botón. Para un paquete sin página usa `panel: false`. Las acciones con `internal: true` se reservan para llamadas desde una página.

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

2. Crea `plugins/demo/Panel.vue`. El único módulo importable es `vue`. Usa clases literales de WindRust. El anfitrión entrega las propiedades `messages` con traducciones, `invoke` para las operaciones permitidas, `action` con el identificador y `config` con los parámetros.

```vue
<script setup>
const props = defineProps(['config'])
</script>
<template>
  <main class="grid h-screen place-items-center text-3xl">{{ props.config.note || 'Demo' }}</main>
</template>
```

3. Abre **Ajustes → Plugins → Recargar plugins** en el ordenador. Rust valida manifiestos, identificadores y compatibilidad con el tablero antes de publicar el catálogo completo. Si rechaza el cambio, la sesión conserva el catálogo anterior. Corrige los archivos antes de reiniciar. El navegador compila el componente al abrirlo.
4. En **Ajustes → Panel → Añadir botón**, busca **Mostrar nota**, escribe el texto y guarda. Para retirar un plugin elimina primero sus botones guardados, después retira la carpeta y recarga el catálogo.

Puedes añadir páginas y reutilizar operaciones registradas sin recompilar Next Desk. Las capacidades nativas como audio, Sonora, OBS y lectura de métricas tienen adaptadores explícitos en Rust. Una operación nueva del sistema requiere implementar, validar y compilar su adaptador. El manifiesto no puede ejecutar comandos arbitrarios.

## Esquemas e idiomas

Cada título, descripción, aviso y mensaje incluye `es` y `en`. Puedes añadir `de`, `fr`, `it`, `pt-BR`, `ja` y `zh-CN`. Si falta el idioma elegido, Next Desk usa el texto en inglés de esa entrada. Por ejemplo, para traducir el campo del ejemplo anterior, sustituye su propiedad `title` por este objeto.

```json
{ "es": "Texto", "en": "Text", "de": "Text", "fr": "Texte", "it": "Testo", "pt-BR": "Texto", "ja": "テキスト", "zh-CN": "文本" }
```

En la plantilla inicial puedes registrar en `messages` una clave `pad.<id del botón>`. Solo se traduce si coincide la etiqueta española guardada. Para destacar controles directos como los de audio, puedes añadir `"keyStyle": "solid"` a la acción. El tema personalizado tiene prioridad sobre este acabado.

Cada entrada en `fields` define un título por idioma y un tipo. Las acciones usan una lista de claves de esos campos. Se admiten cadenas con límite de longitud o enumeración y enteros con mínimo y máximo no negativos. Usa `required` para marcar campos obligatorios y `default` para definir el valor inicial. El [manifiesto de Sonora](../../plugins/sonora/manifest.json) ilustra las tres variantes. Las claves de una enumeración se traducen con `messages`, conservando su valor original en el archivo.

El registro de acciones genera los grupos del selector. El editor convierte la definición en un esquema para `SchemaForm` de Remake UI y valida antes de guardar. Rust vuelve a validar las claves, tipos y límites con el mismo manifiesto. Las etiquetas personalizadas preservan el idioma en que se escribieron. Algunos diagnósticos del anfitrión siguen en español.

El campo `widget` permite elegir un control compacto. Usa `shortcut` para una combinación, `application` para un identificador instalado, `session` para un flujo de audio o `percent` para un entero entre 0 y 100. Consulta los manifiestos de [teclado](../../plugins/keyboard/manifest.json), [lanzador](../../plugins/launcher/manifest.json) y [mezclador](../../plugins/mixer/manifest.json). El grabador comparte la ordenación de modificadores de [TikTools](https://github.com/RemakeLive/plugins-example-tiktools/tree/96c25a600adcfa89dceb4d8eee11e3a76a494de8/plugins/hotkeys) bajo [MIT](../../plugins/keyboard/LICENSE).

Los paneles reciben `theme` y las variables CSS `--accent`, `--surface`, `--background`, `--radius` y `--gap`. Proporciona valores de respaldo para el tema original. Por ejemplo, usa `color: var(--accent, #c0f388)`.

El campo de Sonora declara `"suggestions": "sonora.search"`. Rust exige una búsqueda interna de solo lectura del mismo plugin. El editor envía `text` y el filtro opcional `filter`. Guarda la consulta y descarta el identificador temporal.

Usa `"widget": "search"` para un campo de texto con dictado. Añade `"voiceSearch": true` al manifiesto de una pantalla para mostrar el micrófono del anfitrión. Observa `props.dictation?.value` para recibir `{ text }` o `{ focus: true }` y enfocar la entrada manual. El iframe no recibe audio. Marca los controles horizontales propios con `data-no-swipe` para excluirlos del gesto de volver.

## Compilación y permisos

El [compilador](../../src/stage/) adapta la extracción de clases, el enlace de módulos y el trabajo en segundo plano de [Stage Engine](https://github.com/RemakeLive/stage-engine/tree/0e2be5e2668a47eb3e853eac96a07581fc6c4950/src/compiler) bajo [licencia MIT](../../src/stage/LICENSE). Vize y WindRust se ejecutan en un worker del navegador cuando se abre la primera página de un plugin. Los dos archivos WASM suman aproximadamente 10,3 MB comprimidos en este build. Se cachean por URL y el resultado de compilar cada componente se conserva en memoria hasta recargar.

El componente se monta en un iframe con `sandbox="allow-scripts"` y una política de contenido que bloquea conexiones de red directas. Un `MessageChannel` transmite comandos y resultados. Las credenciales del usuario quedan en el anfitrión. Instala únicamente código local de confianza. La recarga admite directorios locales y no verifica firmas de terceros.

En edición, **Nueva carpeta → Pantalla** convierte cualquier plugin con `panel: true` en una tecla que abre su vista completa. El anfitrión y los móviles vinculados navegan desde la misma cuadrícula. Guardar la página de Sonora concede acceso a su cola, búsquedas y transporte. Un botón de comando individual solo ejecuta sus parámetros guardados. Las páginas de la cuadrícula comparten los permisos del tablero.

El adaptador de Sonora procede del [ejemplo de TikTools](https://github.com/RemakeLive/plugins-example-tiktools/tree/96c25a600adcfa89dceb4d8eee11e3a76a494de8/plugins/sonora) bajo [licencia MIT](../../plugins/sonora/LICENSE). No hace falta ejecutar TikTools junto con Next Desk.

### Serein

[Pantalla de Serein con datos de llamada simulados](https://remakelive.github.io/Next-Desk/es/demo.html?scene=serein)

El [menú de Serein](https://github.com/ViceVerse-cz/Serein/blob/cba7149f9544499ae88182176337b048e37767ec/crates/platform/src/tray.rs) agrupa dos casillas de voz y la operación de desconexión entre separadores. El adaptador Linux identifica la bandeja `serein` y comprueba la estructura antes de usar las casillas. Recupera el estado de la llamada a partir de la disponibilidad de desconexión. No solicita etiquetas de cuenta ni de canal. Solo permite cambiar el micrófono, la escucha y mostrar la ventana. Si falta la bandeja o el formato es incompatible, se conserva la sección de volumen general.
