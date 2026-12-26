# Plugins en Next Desk

Un plugin puede registrar comandos para los botones, una página que sustituye a la cuadrícula o ambas cosas. El botón **Atrás** pertenece al anfitrión, así que se puede volver incluso si el componente falla al compilar. La tecla Escape también cierra la página.

| Ejemplo | Interfaz | Límite del anfitrión |
| --- | --- | --- |
| [Sonora](../plugins/sonora/) | Reproductor, búsqueda, cola y seis acciones configurables. | [Adaptador de protocolo 2](../server/sonora.rs) sobre socket Unix o canal con nombre de Windows. Solo devuelve título, artistas y duración, con un máximo de 100 entradas próximas. |
| [Monitor](../plugins/monitor/) | Historial de CPU, memoria, disco, tráfico acumulado y tiempo encendido. | Una lectura interna de métricas agregadas, sin nombres de procesos ni rutas. |
| [OBS Studio](../plugins/obs/) | Catorce comandos y campos específicos para escena y atajo. | [Cliente de OBS](../server/obs.rs) conectado a la interfaz de bucle local. Solo se aceptan los comandos de los botones guardados. |

![Página de Sonora con una cola simulada](sonora.png)

## Registrar una extensión

Los plugins de esta versión se revisan y se empaquetan con la aplicación. El JSON de un tablero solo referencia acciones registradas. No permite cargar código Vue, rutas del sistema o direcciones de servicios arbitrarios.

1. Define `plugins/<id>/manifest.json`. La versión del contrato es 1. Cada acción usa el prefijo del plugin. Las acciones con `internal: true` solo se ofrecen a su página. Ejemplo mínimo para una página de lectura.

```json
{
  "id": "monitor",
  "version": 1,
  "panel": true,
  "title": { "es": "Monitor", "en": "Monitor" },
  "messages": { "loading": { "es": "Cargando…", "en": "Loading…" } },
  "fields": {},
  "actions": [
    { "id": "monitor.read", "internal": true, "title": { "es": "Leer", "en": "Read" } }
  ]
}
```

2. Registra el manifiesto en [registry.ts](../src/registry.ts). Para una página, pasa un cargador de texto como segundo argumento. Para un paquete de comandos como OBS usa `panel: false` y omite el cargador.

```ts
import monitor from '../plugins/monitor/manifest.json'
registerPlugin(monitor, async () => (await import('../plugins/monitor/Panel.vue?raw')).default)
```

3. Implementa la página como un componente Vue de archivo único. El único módulo importable es `vue`. Las clases de WindRust deben poder detectarse como cadenas literales. El anfitrión entrega dos propiedades, `messages` con las traducciones activas e `invoke` para las acciones autorizadas.

```vue
<script setup>
import { ref, onMounted } from 'vue'
const props = defineProps(['invoke', 'messages'])
const text = ref(props.messages.loading)
onMounted(async () => {
  const { cpu } = await props.invoke('monitor.read')
  text.value = cpu + '%'
})
</script>
<template>
  <main class="flex items-center justify-center">{{ text }}</main>
</template>
```

4. Incluye el manifiesto en [server/plugins.rs](../server/plugins.rs). Añade un adaptador tipado a `Request`, valida los parámetros en `request` y ejecuta solo las operaciones previstas en `execute`. Prueba comandos desconocidos, argumentos manipulados, revocación y el flujo completo en Playwright.
5. Ejecuta `npm run check`, `npm run build`, `npm test` y `npm run e2e`. Las pruebas de navegador compilan las páginas dinámicas al abrirlas.

## Esquemas e idiomas

Cada entrada en `fields` define un título por idioma y un tipo. Las acciones usan una lista de claves de esos campos. Se admiten cadenas con límite de longitud o enumeración y enteros con mínimo y máximo no negativos. Usa `required` para marcar campos obligatorios y `default` para definir el valor inicial. El [manifiesto de Sonora](../plugins/sonora/manifest.json) ilustra las tres variantes. Las claves de una enumeración se traducen con `messages`, conservando su valor original en el archivo.

El registro de acciones genera los grupos del selector. El editor convierte la definición en un esquema para `SchemaForm` de Remake UI y valida antes de guardar. Rust vuelve a validar las claves, tipos y límites con el mismo manifiesto. Las etiquetas personalizadas preservan el idioma en que se escribieron. Algunos diagnósticos del anfitrión siguen en español.

## Compilación y permisos

El [compilador](../src/stage/) adapta la extracción de clases, el enlace de módulos y el trabajo en segundo plano de [Stage Engine](https://github.com/RemakeLive/stage-engine/tree/0e2be5e2668a47eb3e853eac96a07581fc6c4950/src/compiler) bajo [licencia MIT](../src/stage/LICENSE). Vize y WindRust se ejecutan en un worker del navegador cuando se abre la primera página de un plugin. Los dos archivos WASM suman aproximadamente 10,3 MB comprimidos en este build. Se cachean por URL y el resultado de compilar cada componente se conserva en memoria hasta recargar.

El componente se monta en un iframe con `sandbox="allow-scripts"` y una política de contenido que bloquea conexiones de red directas. Un `MessageChannel` transmite comandos y resultados. Las credenciales del usuario quedan en el anfitrión. Este aislamiento sirve para extensiones incluidas en la distribución. La instalación de código de terceros sin revisar queda pendiente.

El equipo puede abrir páginas desde Ajustes. Para abrirlas desde un móvil vinculado hay que guardar un botón de página. Guardar la página de Sonora concede acceso a su cola, búsquedas y transporte. Un botón de comando individual solo ejecuta sus parámetros guardados. Las páginas de la cuadrícula comparten los permisos del tablero.

El adaptador de Sonora procede del [ejemplo de TikTools](https://github.com/RemakeLive/plugins-example-tiktools/tree/96c25a600adcfa89dceb4d8eee11e3a76a494de8/plugins/sonora) bajo [licencia MIT](../plugins/sonora/LICENSE). No hace falta ejecutar TikTools junto con Next Desk.

## Qué conviene compartir en Remake UI

Ya usamos `Button`, `TextField`, `Tabs` y `SchemaForm`. Hay dos candidatos para la biblioteca compartida.

- Generalizar [useReorder](../src/reorder.ts) para listas y cuadrículas. Recibiría identificadores y emitiría movimientos, con soporte de puntero, teclado, foco y anuncios de posición para lectores de pantalla.
- Incorporar a `SchemaForm` un estado vacío explícito para enteros opcionales. En Next Desk una casilla permite distinguir «sin posición» de «primera posición». Un control común evitaría repetir esta lógica.

El compilador de componentes es candidato a un paquete de Stage Engine. Los permisos, el modelo del tablero y los adaptadores de Sonora y OBS son responsabilidad de Next Desk.
