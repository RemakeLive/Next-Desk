# Desarrollo

Necesitas Node.js 24 o posterior, npm, Rust estable 1.100 o posterior y el enlazador de tu plataforma.

```sh
git clone https://github.com/RemakeLive/Next-Desk.git
cd Next-Desk
npm ci
npm run package
```

El binario con la interfaz integrada y la carpeta de plugins se generan en `target/release/`. Para desarrollo, `npm run dev` compila e inicia Rust y Vite en [127.0.0.1:5173](http://127.0.0.1:5173). Reinicia el comando después de cambiar el código Rust. Para usar la versión de depuración sin Vite, ejecuta `npm run build` y después `npm start` o `npm run lan`.

## Arquitectura

- Vue 3, TypeScript y Vize componen la interfaz. [Remake UI](https://github.com/RemakeLive/remake-ui) aporta botones, campos de texto, pestañas y formularios dinámicos.
- [WindRust](https://github.com/RemakeLive/windrust) genera CSS a partir de clases literales en las plantillas Vue durante la compilación. Las páginas de plugins se compilan bajo demanda en el navegador con Vize y WindRust WASM, usando código de [Stage Engine](https://github.com/RemakeLive/stage-engine).
- [RemakeLive Host](https://github.com/RemakeLive/host-runtime) sirve el panel local con Axum. Cada dirección LAN tiene su propio servidor con permisos limitados. Ambos usan el mismo estado en Rust.
- `server/board.rs` valida el panel antes de guardarlo mediante un archivo temporal. `server/controls/` implementa las acciones permitidas por plataforma. El servidor resuelve los botones por identificador y valida los comandos de plugins con sus manifiestos.
- La fuente Figtree se sirve localmente bajo la [SIL Open Font License](../public/OFL.txt).

## Pruebas

```sh
npm run check
npm run build
npm test
npx playwright install chromium
npm run e2e
```

Las pruebas de Rust usan archivos temporales y simulan el audio. Comprueban validación, permisos, vinculación, revocación y persistencia. Playwright abre el servidor real y verifica en Chromium la edición, el guardado, los atajos, el QR con una invitación simulada y el espacio disponible en ocho tamaños de pantalla. También comprueba la carga diferida de WASM, el aislamiento del iframe, una cola simulada de Sonora, el mezclador, las pestañas del buscador, la instalación del plugin de ejemplo, el monitor real, el orden de los botones, la importación y el cambio de idioma.

## Recorrido visual

Usa [la guía de grabación](DEMO.md) para regenerar el MP4 y las capturas a partir del paquete de producción. El proyecto incluye las fuentes y la receta del vídeo. Las pruebas de regresión no necesitan grabarlo.

## Sitio de las guías

El sitio se construye aparte con [VizePress](https://github.com/RemakeLive/vizepress), versión alfa fijada en `handbook/package-lock.json`. Requiere Node 24. Desde la raíz ejecuta lo siguiente.

```sh
npm ci --prefix handbook
npm run build --prefix handbook
npm run preview --prefix handbook
```

Edita [GUIDE.md](GUIDE.md) y [PLUGINS.md](PLUGINS.md). El paso de preparación genera las dos páginas y copia las capturas enlazadas. Las notas de desarrollo, la paridad, la grabación y las propuestas internas quedan fuera del sitio. Para servir en una subruta, define `VIZEPRESS_BASE` con las barras inicial y final al compilar y previsualizar. La salida estática queda en `handbook/.vizepress/dist/`.

`npm run check` comprueba que todos los idiomas de la interfaz y los manifiestos distribuidos tengan traducciones. Los plugins externos pueden ofrecer solo los idiomas base.
