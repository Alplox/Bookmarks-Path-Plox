# AGENTS.md — Bookmarks Path Plox

> **Leer por completo antes de modificar cualquier archivo.**
> **Regla evolutiva obligatoria:** este archivo es auto-evolutivo. Ante **cualquier cambio importante** (arquitectura, permisos, mensajes, ajustes, opciones de UI, dependencias, versión o corrección de comportamiento), **actualízalo en la misma sesión/cambio** para que nunca contenga información obsoleta. Si al iniciar una sesión detectas discrepancias entre este archivo y el código, corrige el archivo primero y repórtalo.

---

## 1. Qué es este proyecto

Extensión de Firefox **Manifest V3**, **solo lectura**, que muestra la ruta de carpetas donde está guardado el marcador de la página activa, permite reposicionar/configurar esa etiqueta y ofrece un panel lateral de búsqueda por ramas.

- **Usuario**: prefiere mínimos permisos, cero fricción irreversible y sin cambios al orden por defecto de los marcadores. Toda acción potencialmente destructiva lleva confirmación en dos pasos.
- **Stack**: JavaScript estándar (ES modules en fondo, scripts clásicos en content/options/sidebar/popup), CSS nativo, sin dependencias runtime.
- **Gestor**: `pnpm` (`packageManager: pnpm@11.20.0`, `pnpm-lock.yaml`). Comandos: `pnpm install`, `pnpm test` (`node --test "tests/*.test.mjs"`).
- **Licencia**: `AGPL-3.0-only` (`LICENSE` con texto íntegro).
- **Versión actual**: `0.1.4` (sincronizada entre `manifest.json` y `package.json`; súbela al hacer cambios visibles para forzar recarga en pruebas temporales).
- **ID publicado**: `bookmarks-path-plox@alplox.local` en `browser_specific_settings.gecko`; debe mantenerse estable.
- **Distribución**: extensión aprobada y listada en AMO en https://addons.mozilla.org/es-ES/firefox/addon/bookmarks-path-plox/. AMO gestiona firma y actualizaciones; no usar `update_url` self-hosted.
- **Decisión de manifiesto**: **solo MV3**. En Firefox, MV3 usa event pages (`background.scripts`), no service worker, así que no hay pérdida funcional frente a MV2; el usuario descartó mantener una variante MV2 paralela.

---

## 2. Reglas absolutas

### 2.1 Solo lectura y permisos mínimos

| Regla | Detalle |
| --- | --- |
| Nunca escribir marcadores | `background.js` solo llama a `browser.bookmarks.getTree()`. **Prohibido** `create`, `move`, `update`, `remove`, `removeTree` en cualquier archivo. Los tests (`index` + `security`) lo verifican. |
| Permisos congelados | `permissions: ["bookmarks", "storage"]`, `host_permissions: ["*://*/*"]`. **No añadir** `tabs`, `history`, `menus`, `scripting`, `downloads`, `webRequest`, etc. sin decisión explícita del usuario y actualización de esta guía. La allowlist del manifiesto se valida automáticamente en `tests/security.test.mjs`. |
| Sin egreso de red / sin código remoto | La extensión no contacta servidores externos ni carga código remoto. La única excepción permitida es `fetch(browser.runtime.getURL(...))` para recursos locales del propio paquete. Prohibido `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon`, `eval`/`new Function`, imports remotos y literales `http(s)://` en `src/`. |
| Sin acciones irreversibles sin fricción | «Restablecer valores predeterminados» usa confirmación en dos pasos (`Restablecer` → `Confirmar/Cancelar`) y también borra `bpSidebarView` y `bpLocale`. |
| Contenido de usuario | Nunca `innerHTML`/`outerHTML`/`insertAdjacentHTML` con datos de marcadores ni en runtime. Renderizar con DOM APIs (`textContent`, `createElement`, `replaceChildren`) y SVG parseado con `DOMParser` desde constantes estáticas. Verificado por `tests/security.test.mjs`. |

### 2.2 Límites reales de Firefox (no intentar esquivarlos)

- **Dominios restringidos**: `addons.mozilla.org`, `accounts.firefox.com`, `support.mozilla.org`, `sync.services.mozilla.com`, etc. (`extensions.webextensions.restrictedDomains`) y páginas `about:*`, vista de lectura, PDF viewer → **ningún content script se inyecta**. No es un bug de permisos; documentado en `README.md`.
- **Content scripts NO tienen `browser.tabs`** (MDN: solo `extension.getURL`, `extension.inIncognitoContext`, parte de `runtime`, `i18n`, `storage`, `menus.getTargetElement`). Por eso los enlaces del panel de rama son `<a href target="_blank" rel="noopener noreferrer">` nativos (clic izquierdo + menú contextual de Firefox), y el copiado usa `navigator.clipboard` / `execCommand('copy')`. **No volver a llamar `browser.tabs.*` desde `content.js`.** En el sidebar (página de extensión) los marcadores también son `<a>` nativos con botón de copiado rápido, para conservar el menú contextual del navegador.
- **`sidebarAction.open()` solo funciona en un manejador directo de entrada del usuario**; falla si se llama desde `background.js` en `runtime.onMessage` (verificado: `sidebarAction.open may only be called from a user input handler`). Por eso al hacer clic en una carpeta se abre un **panel de rama dentro de la página** (Shadow DOM); si el sidebar ya está abierto, se sincroniza vía `SHOW_BRANCH`. El sidebar se abre desde el popup (`browser.sidebarAction.open()`) o `Ctrl+Shift+Y`.
- Firefox no permite abrir una carpeta concreta del gestor nativo de marcadores desde una extensión.

### 2.3 Convenciones de UI

> Antes de tocar UI, carga la skill `make-interfaces-feel-better` (`skill` tool). Si no está instalada en el entorno: `npx skills add jakubkrehel/make-interfaces-feel-better@make-interfaces-feel-better`.

- Sin `transition: all`; transiciones exactas `150ms cubic-bezier(0.2, 0, 0, 1)` (auto-hide opacity `200ms`).
- `scale(0.96)` en `:active` de botones/interactivos; `prefers-reduced-motion` desactiva animaciones/transiciones.
- Radio concéntrico: exterior = interior + padding. Sombras en capas transparentes para elevación; borde solo para estructura/estado.
- Un único juego de SVG inline con `stroke-width: 1.5`, `fill: none` (salvo el grip de puntos), `currentColor`; estado activo por color, outline vs fill. Sin emojis.
- Área táctil ≥ 40×40 px (44×44 en móvil), extendida con `::after` si el control visible es más pequeño.
- `font-variant-numeric: tabular-nums` en contadores; `-webkit-font-smoothing: antialiased`; `text-wrap: pretty/balance`; nombres largos **una sola línea con ellipsis + `title` completo**.
- Soporte `prefers-color-scheme: dark` en todas las superficies; aislamiento del CSS de página mediante Shadow DOM (`mode: "open"` en `#bookmarks-path-plox-host`).

### 2.4 Internacionalización (i18n)

- `default_locale: "es"`; idiomas en `_locales/{es,en}/messages.json` (español e inglés). Por defecto sigue `browser.i18n.getUILanguage()`; el usuario puede forzar idioma en Ajustes (`bpLocale`: `"auto" | "es" | "en"`, en `storage.local`, independiente de `bpSettings`).
- **Toda cadena visible o de accesibilidad pasa por `_locales`**: manifiesto (`__MSG_*__`), HTML (`data-i18n`, `data-i18n-placeholder`, `data-i18n-title`, `data-i18n-aria` aplicados por `i18n.js`), JS de páginas/content (`BookmarkPathI18n.t(key, ...args)` desde el bundle `locales.js`), y `background.js` carga `_locales/*.json` por `fetch` y respeta `bpLocale`.
- `locales.js` es **generado** (`pnpm build:locales`) desde `_locales/*/messages.json`; no editarlo a mano. Al cambiar `_locales`, regenerarlo.
- Nunca dejar texto visible en español hardcoded ni sustituir nombres reales de carpetas por etiquetas inventadas. Los placeholders `$1`/`$2` deben coincidir entre idiomas; los tests lo verifican.
- Al añadir un idioma: copiar claves de `en`, traducir `message` manteniendo placeholders, ejecutar `pnpm build:locales`; `pnpm test` exige paridad de claves y placeholders.

### 2.5 Rendimiento del panel

1. Índice plano precalculado en el fondo **una sola vez** por cambio de marcadores (`buildBookmarkIndex`): `byUrl`, `byId`, `records` con `haystack` en minúsculas, `folders` con contadores, `roots`.
2. Búsqueda `O(N)` sobre strings (`searchRecords`), **debounce 60 ms** en el input, descarte de respuestas obsoletas por `requestId`.
3. Resultados **acotados a 150**, `DocumentFragment` + `replaceChildren` único.
4. Árbol con indentación **tope 6 niveles** (`MAX_VISUAL_DEPTH`) y clases `is-flush` + `⋯` a partir de ahí; carga de carpetas **bajo demanda** (`GET_FOLDER`) en navegación y vista Lista. Meta: ~3 ms por búsqueda sobre 10.000 marcadores (verificado en test).

### 2.6 Idioma del código

- **Idioma predominante del código: inglés.** Comentarios, nombres de variables/funciones, mensajes de consola, textos de tests, scripts de herramientas y documentación técnica dentro del código deben escribirse en inglés.
- **Excepción:** las cadenas visibles para el usuario van en `_locales/*/messages.json` (es/en) según la regla 2.4; los datos/fixtures de prueba pueden usar cualquier idioma cuando el caso lo requiera, pero por defecto usar inglés.
- No introducir comentarios ni explicaciones nuevas en español en archivos de código (`.js`, `.mjs`, `.css`, `.html`, etc.).

---

## 3. Mapa de archivos

Estructura: el código de la extensión vive en `src/` (runtime) y la UI por superficie en `src/options/`, `src/popup/`, `src/sidebar/`. El manifiesto queda en la raíz.

| Archivo | Rol |
| --- | --- |
| `manifest.json` | MV3, `default_locale: "es"` con `__MSG_*__`, permisos mínimos, `background` (module), `content_scripts` (`src/locales.js` → `src/i18n.js` → `src/settings.js` → `src/content.js`, `document_start`), `action` popup, `sidebar_action`, `options_ui`, comandos `_execute_sidebar_action` (`Ctrl+Shift+Y`) y `BP_REVEAL_PATH` (`Alt+Shift+P`) |
| `_locales/es/`, `_locales/en/` | `messages.json` con todas las cadenas visibles y de accesibilidad |
| `src/locales.js` | Bundle generado por `tools/build-locales.mjs` desde `_locales`; lo cargan content scripts y páginas. No editar a mano. |
| `src/i18n.js` | Helper clásico singleton `BookmarkPathI18n`: `t()`, `apply()` para `data-i18n*`, selector `bpLocale` (`auto`/`es`/`en`), sincronización liberable por `storage.onChanged`, `onChange()` con `unsubscribe` |
| `src/bookmark-index.js` | Módulo puro: `normalizeUrl`, `buildPathIndex`, `buildBookmarkIndex`, `folderChain`, `searchRecords`, `findPaths`, `SEPARATOR = " › "`, `ROOT_FALLBACK_LABELS` |
| `src/background.js` | Índice en memoria, carga bundles de locale por `fetch`, respeta `bpLocale`, `rebuild()` debounced 120 ms ante eventos `bookmarks.on*` y cambio de idioma, `broadcast()` a tabs + extension pages, handlers de mensajes, `commands.onCommand` |
| `src/settings.js` | Script clásico compartido (`globalThis.BookmarkPathSettings`): `STORAGE_KEY`, `PATH_SEPARATOR`, `DEFAULT_SETTINGS`, `PRESETS` (9 anclas con `labelKey`), `clamp`, `sanitizeSettings`, `loadSettings`, `coordinatesFor`, `formatPath`, `presetLabel` |
| `src/content.js` | Etiqueta + panel de rama + barra de reactivación, todo en Shadow DOM abierto. Estado: `settings`, `settingsTouched`, `currentPaths`, `collapsed`, `dockPinned`, `hideTimer`, `hoveredOrFocused`, `drawerOpen`, `currentDrawerFolderId`, `revivedAt`, `pathRequestId`, `lastUrl`, `urlPollTimer`, `frameId`, `pointer`. Funciones clave: `applyPosition`, `renderPaths`, `createPathSpan`, `openFolder`, `loadDrawerFolder`, `createDrawerBookmarkRow`, `copyText`, `requestPaths`, `checkUrlChange`, `armHideTimer`, `wake`, `syncHoverFocus`, `setFaded`/`positionRevive`, `applySettingsUI` |
| `src/options/options.html/.css/.js` | Ajustes: selector de idioma, 3×3 preajustes + margen + vista previa, `pathMode`, `omitRoot`, `autoHide` + delay, `docked`, restablecimiento con confirmación, bloque de permisos/solo lectura, pill de versión (clic = comprobación de actualizaciones best-effort), enlace al repositorio |
| `src/sidebar/sidebar.html/.css/.js` | Panel lateral: buscador, selector `Árbol / Lista` (`bpSidebarView`), árbol con tope de profundidad, vista Lista plana con ruta abreviada, `SHOW_BRANCH`, marcadores como `<a>` nativos + botón de copia |
| `src/popup/popup.html/.css/.js` | Ruta de la pestaña activa + botones con icono «Buscar en ramas» (`sidebarAction.open()`) y «Ajustes de posición» |
| `icons/icon.svg`, `icon-48.png`, `icon-96.png` | Iconos de la extensión (SVG fuente + PNG). |
| `tools/build-locales.mjs`, `tools/build-xpi.mjs` | Genera `src/locales.js` desde `_locales` y empaqueta el XPI en `dist/` (solo `_locales/`, `icons/`, `src/`, `manifest.json`) |
| `tests/index.test.mjs` | 17 tests `node --test`: normalización, índice, búsqueda + escala 10k, permisos/ausencia de escritura, popup, i18n (paridad, claves usadas, bundle/selector, ciclo de vida), settings, inicialización del content script, navegación SPA y caché del sidebar |
| `tests/security.test.mjs` | 8 tests de auditoría: allowlist estricta del manifiesto, metadatos AMO (sin `update_url` self-hosted, `data_collection_permissions` explícito), sin egreso de red/APIs sensibles, solo lectura de marcadores, sin `innerHTML`/`outerHTML`/`insertAdjacentHTML` en runtime, sin deps runtime/scripts de install, XPI con archivos esperados, `src/locales.js` sin drift |
| `.github/workflows/ci.yml` | CI en PR/push: `pnpm install --frozen-lockfile`, `build:locales` limpio, `pnpm test`, `web-ext lint`, `pnpm audit --prod` |
| `.github/CODEOWNERS`, `.github/pull_request_template.md` | Revisión obligatoria en superficies sensibles y checklist de seguridad para PRs |
| `SECURITY.md` | Política de seguridad: objetivos read-only/transparente, reporte privado de vulnerabilidades y verificaciones |
| `README.md`, `LICENSE`, `AGENTS.md` | Documentación de usuario, AGPL-3.0-only, esta guía |

### Settings (`bpSettings` en `storage.local`)

```js
{
  position: "top-right" | ... | "custom",  // 9 PRESETS o coords libres
  lastPreset: "top-right",                 // para «Volver al preajuste»
  margin: 12,                              // 0..48 px
  custom: { nx: 1, ny: 0 },                // fracción 0..1 del espacio disponible
  pathMode: "full" | "leaf",
  omitRoot: false,                         // omite nivel 1 en rutas mostradas
  autoHide: false,
  autoHideDelay: 5,                        // 2..30 s
  docked: false,
}
```

Claves independientes: `bpSidebarView: "tree" | "list"`, `bpLocale: "auto" | "es" | "en"`.

### Contrato de mensajes `runtime`

| Mensaje | Respuesta | Uso |
| --- | --- | --- |
| `GET_PATHS { url }` | `{ type: "PATHS", paths: [{ pathText, path, folderIds }] }` | etiqueta y popup (**son objetos, no strings**) |
| `SEARCH { query, limit }` | `{ type: "SEARCH_RESULTS", total, truncated, matches: [{ id, title, url, path, folderIds }] }` | sidebar |
| `GET_ROOTS` | `{ type: "ROOTS", roots: [{ id, title, totalCount }] }` | sidebar |
| `GET_FOLDER { id }` | `{ type: "FOLDER", folder: { id, title, path, folders, bookmarks } }` | sidebar y panel de rama |
| `GET_FOLDER_CHAIN { folderId }` | `{ type: "FOLDER_CHAIN", chain: [{ id, title, totalCount }] }` | panel de rama / `SHOW_BRANCH` |
| `OPEN_BRANCH { folderId, url? }` | `{ type: "OPENED" }` | sincroniza sidebar si está abierto (no abre `sidebarAction`); `url` opcional indica la página activa a destacar |
| `REVEAL_PATH` | — | broadcast desde `BP_REVEAL_PATH` (`Alt+Shift+P`) → `wake()` |
| `PATHS_INVALIDATED` | — | broadcast al cambiar marcadores → etiqueta y sidebar se refrescan |
| `SHOW_BRANCH { folderId, url? }` | — | background → sidebar: cambia a Árbol, expande esa rama y destaca el marcador activo (`url`) |

---

## 4. Comportamientos frágiles (no romper)

1. **`loadSettings()` lee `STORAGE_KEY`**, no esparce `DEFAULT_SETTINGS` como claves de `storage.local.get` (bug histórico: los ajustes nunca se cargaban).
2. **`settingsTouched`** evita que un `loadSettings()` tardío sobrescriba un cambio del usuario al inicio.
3. **Autoocultar**: solo se rearma por carga/cambio de ruta, interacción con la etiqueta, navegación, `REVEAL_PATH` o barra de reactivación. **Nunca** escuchar `pointermove`/`scroll`/`keydown` globales (bug histórico: el timer se reiniciaba siempre y nunca volvía a ocultarse).
4. **Barra de reactivación (`.bp-revive`)**: al ocultarse, deja una barra fina de 3 px en el borde más cercano con hit area 44×44 px (`positionRevive`). `pointerenter` y `click/tap` llaman `reviveCard()`; `revivedAt` evita que ese toque contraiga la tarjeta. Esencial en móvil (sin hover).
5. **`omitRoot` recorta el primer segmento siempre que está activo**, sin `length > 1`: si el marcador está directamente en una raíz, no queda texto de nivel 1, solo el icono de carpeta clicable con `title`/tooltip con la ruta real. **Nunca sustituir el nombre de la raíz por «/»** (técnicamente falso, decisión del usuario).
6. **Etiqueta multi-ruta**: `renderPaths` pintaba antes strings; ahora `normalizeEntry` acepta `{pathText, path, folderIds}`. `popup.js` debe extraer `entry.pathText` o muestra `[object Object]` (test funcional incluido).
7. **Panel de rama**: enlaces nativos `<a target="_blank">` + botón de copia con `copyText` (clipboard API + respaldo textarea en `document.documentElement` y `execCommand('copy')`, no dentro del Shadow DOM). Al abrir una carpeta, destaca el marcador de la página activa (`normalizeUrl(location.href)`) con `is-active`/`aria-current="true"` y hace `scrollIntoView({ block: "nearest" })`; las subcarpetas que están en la ruta del marcador activo se marcan con `is-path-active`/`aria-current="location"`.
8. **Sidebar**: no repetir la ruta bajo cada marcador (la jerarquía se lee por indentación). Vista Árbol mantiene las raíces reales; `omitRoot` solo afecta a la ruta abreviada de la vista Lista y a la etiqueta flotante. Cuando recibe `SHOW_BRANCH` con `url`, destaca el marcador activo (`.bm-row.is-active`) y lo lleva a la vista al cargar la carpeta destino.
9. **Restablecer** limpia `bpSettings`, `bpSidebarView` y `bpLocale`.
10. **Una sola tarjeta por página**: `content.js` guarda `globalThis.__bookmarksPathPloxLoaded` y elimina un `#bookmarks-path-plox-host` previo antes de crear el nuevo. Evita tarjetas duplicadas cuando Firefox reinyecta el content script en pestañas abiertas tras recargar la extensión temporal.
11. **Inicialización del content script**: `parseSvg` debe declararse antes de construir la tarjeta. La construcción crea iconos inmediatamente; una declaración `const` posterior provoca un `ReferenceError` por la zona temporal muerta y evita que se monte `#bookmarks-path-plox-host`.
12. **Navegación SPA**: algunas páginas (por ejemplo, YouTube) cambian `location.href` desde el contexto aislado de la página sin emitir un evento de historial observable para el content script. `content.js` conserva `lastUrl`, comprueba el URL cada 250 ms mientras la página está visible y descarta respuestas cuyo URL ya cambió antes de renderizarlas, para que una tarjeta no conserve la ruta de la página anterior.
13. **Ciclo de vida de i18n**: `i18n.js` es singleton por documento para que una reinyección no acumule listeners de `storage.onChanged`; `onChange()` devuelve un `unsubscribe` y al borrar `bpLocale` vuelve explícitamente a `"auto"`.
14. **Caché del árbol lateral**: `loadedFolders` solo es válida para el árbol DOM actual; `renderRoots()` la limpia al reconstruir raíces y un `GET_FOLDER` sin respuesta elimina el ID para permitir reintentar.

---

## 5. Pruebas

```bash
pnpm test                       # 25 tests (funcionales + auditoría de seguridad), sin dependencias
pnpm build:locales              # regenera src/locales.js (debe quedar sin diff)
pnpm build:xpi                  # empaqueta dist/bookmarks-path-plox-<version>.xpi
node --check <archivo>.js       # comprobación de sintaxis
```

**CI (`.github/workflows/ci.yml`):** en PR/push ejecuta `pnpm install --frozen-lockfile`, verifica que `src/locales.js` no tenga drift, corre `pnpm test`, ejecuta `web-ext lint` y `pnpm audit --prod`. Los cambios en superficies sensibles (`manifest.json`, background/content, package/lockfile, workflows/tools) requieren revisión (CODEOWNERS + plantilla de PR).

**Prueba manual en Firefox:** `about:debugging#/runtime/this-firefox` → *Cargar complemento temporalmente* → `manifest.json`. Se descarga al cerrar Firefox. Tras cambios, **Quitar + recargar** (o recargar la extensión) y verificar la versión en *about:debugging* para descartar caché.

**Arnés de QA visual (solo desarrollo, en temp, nunca en el repo):** servidor HTTP local que sirve los archivos reales con un stub de `globalThis.browser` para `options.html`, `sidebar.html` y `content.js` con datos sintéticos (incluidos rutas de 30+ niveles y nombres largos). **Desinstalar la extensión real antes de usar el arnés**: si está instalada, también se inyecta en `127.0.0.1` y ambos content scripts colisionan en `#bookmarks-path-plox-host`.

**Semilla de marcadores para pruebas en un perfil temporal:** insertar en `places.sqlite` del perfil activo (`moz_places` + `moz_bookmarks`, `dateAdded` en microsegundos, `foreign_count`, GUID único) y **reinstalar la extensión** para forzar `rebuild()` del índice (escribir en SQLite no dispara `bookmarks.onCreated`).

---

## 6. Regla de auto-evolución (checklist al cerrar cada cambio)

- [ ] ¿Cambió la versión, permisos, mensajes, claves de storage, ajustes o comportamiento visible? → actualizar secciones 1, 3 o 4 de este archivo.
- [ ] ¿Se añadió o cambió un texto visible / aria-label / tooltip? → añadir o actualizar la clave en **todos** `_locales/*/messages.json` y usarla desde el código (sección 2.4).
- [ ] ¿Se descubrió un bug de Firefox o una restricción nueva? → añadirlo a 2.2 o 4.
- [ ] ¿Se añadió/quitó un archivo? → actualizar el mapa de la sección 3.
- [ ] ¿Cambiaron los comandos de prueba o el flujo de instalación? → actualizar la sección 5 y `README.md`.
- [ ] `pnpm test` pasa y `AGENTS.md` no contradice el código.
