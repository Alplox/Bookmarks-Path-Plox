# Bookmarks Path Plox

Extensión de Firefox (Manifest V3) que muestra **la ruta de carpetas donde está guardado el marcador de la página actual**, permite **reposicionarla y configurarla**, y ofrece un **panel lateral de búsqueda por ramas**.

## Qué hace

**Etiqueta flotante**
- Muestra la ruta completa (`Carpeta › Subcarpeta › ...`) cuando la página abierta está guardada; si no lo está, no aparece nada.
- **Varias rutas**: si la misma URL está guardada en varias carpetas, muestra una línea por cada ruta (y todas en el tooltip).
- **Detalle configurable**: `Ruta completa` o `Solo carpeta final`.
- **Rutas clicables**: cada carpeta de la ruta se puede pulsar para abrir un **panel de rama dentro de la página** con esa carpeta, subcarpetas y marcadores (navegable por la ruta de migas). Los marcadores son enlaces `<a target="_blank">` nativos: clic izquierdo abre en pestaña nueva y clic derecho da el menú contextual normal de Firefox («Copiar enlace», etc.); además cada fila tiene un botón de **copiado rápido**. Si además tienes el panel lateral abierto, sincroniza la misma rama allí. Firefox no permite a una extensión abrir una carpeta concreta del gestor nativo ni llamar a `sidebarAction.open()` desde un content script, por lo que este panel propio es la vía fiable sin permisos adicionales.
- **Omitir carpeta raíz (nivel 1)**: opción que oculta el primer nivel en las rutas mostradas (`Proyectos › 2026` en vez de `Bookmarks Toolbar › Proyectos › 2026`) sin inventar un «/» ni alterar la estructura real; la ruta completa sigue en el tooltip, en el panel de ramas y en la búsqueda.
- **Posición**: 9 preajustes + margen con vista previa, o arrastre libre guardado; al enfocarla, las flechas la mueven (8 px / 24 px con `Shift`).
- **Autoocultar por inactividad**: se desvanece tras 2–30 s sin interacción **con la etiqueta** (no se reactiva por mover el ratón por el resto de la página) y deja una **barra fina en el borde más cercano** con área táctil de 44×44 px: al pasar el ratón o tocarla vuelve a mostrarse (también funciona en móvil, sin hover). También reaparece al cambiar de página o con `Alt+Shift+P`; no se aplica en modo dock.
- **Restablecer ajustes**: botón con confirmación en dos pasos para volver a los valores predeterminados (incluida la vista del panel lateral).
- **Modo dock**: contrae la etiqueta a una pestaña fina pegada al borde izquierdo o derecho; se despliega al pasar el ratón o hacer clic (clic fija abierta, `Esc` cierra), y se puede arrastrar verticalmente por el borde.
- Un clic sin arrastrar en modo flotante la contrae a un botón pequeño; otro clic la restaura.

**Panel lateral de búsqueda y ramas**
- Se abre con el botón **Buscar en ramas** del popup, desde el menú de la barra lateral de Firefox o con `Ctrl+Shift+Y`.
- Busca por título, URL o nombre de carpeta (términos separados por espacios, combinados con AND) y muestra los resultados **agrupados en el árbol de ramas** de carpetas; la jerarquía se lee por la indentación, sin repetir la ruta bajo cada marcador.
- Sin texto de búsqueda, muestra las raíces con contadores y carga cada carpeta **bajo demanda** al abrirla.
- Clic en un marcador lo abre en una pestaña nueva; clic derecho muestra el menú nativo del enlace y cada fila tiene botón de copiado rápido.
- **Dos vistas** con selector `Árbol / Lista` (se recuerda tu elección):
  - `Árbol`: jerarquía con indentación **limitada a 6 niveles** y marcador `⋯` a partir de ahí, para que rutas de decenas de carpetas no se desborden horizontalmente.
  - `Lista`: una fila por marcador sin anidación, con la ruta abreviada `… › Padre › Carpeta`, contador de profundidad y tooltip con la ruta completa; al pulsar la ruta abre esa rama en la vista Árbol. Sin búsqueda, permite recorrer carpetas de forma plana con botón «↑ Subir».
- Nombres de carpetas y marcadores en **una sola línea** con `…` y tooltip completo (título y URL), evitando saltos de línea impredecibles.
- Se actualiza automáticamente cuando cambias o mueves marcadores.

## Por qué no se congela al escribir

El panel evita trabajo repetido en cada pulsación:

1. El fondo construye **una sola vez** (y solo cuando cambian los marcadores) un índice plano precalculado con `haystack` en minúsculas por marcador, más un mapa de carpetas y contadores.
2. Cada tecla solo programa una búsqueda con **debounce de 60 ms**; las respuestas obsoletas se descartan por id.
3. La búsqueda es un recorrido lineal sobre strings ya preparados (~3 ms sobre 10.000 marcadores, verificado en `pnpm test`), con **resultado acotado a 150** y sin tocar el DOM.
4. El panel construye el fragmento en memoria y lo inserta de una sola vez (`replaceChildren`), con `content-visibility: auto` en las ramas.

## Qué NO hace

| No hace | Por qué importa |
| --- | --- |
| No crea marcadores ni decide dónde insertarlos | El orden por defecto del navegador se respeta siempre |
| No mueve, renombra ni borra marcadores o carpetas | Solo llama a `bookmarks.getTree()` |
| No «aplana» la jerarquía ni tiene botones irreversibles | Sin acciones destructivas ni confirmaciones engañosas |
| No añade menús contextuales, escaneo de enlaces, sincronización en la nube ni historial | Todo eso exige permisos y servicios que aquí no se piden |

## Permisos utilizados y por qué

La extensión **solo puede leer** tus marcadores: nunca crea, mueve, renombra ni borra nada, y no altera el orden en que se guardan.

| Permiso | Por qué se usa |
| --- | --- |
| `bookmarks` | Leer el árbol para calcular rutas y alimentar el panel de búsqueda. No se usa ningún método de escritura. |
| `storage` | Guardar posición, detalle de ruta, idioma y preferencias de visibilidad. |
| `*://*/*` (acceso a sitios) | Inyectar la etiqueta visual en páginas http/https. No se lee ni se modifica el contenido de la página. |

Sin `history`, `menus` ni `tabs`.

## Idiomas

Incluye **español** (`default_locale: "es"`) e **inglés** en `_locales/{es,en}/messages.json`. Por defecto usa el idioma de Firefox, y en **Ajustes** puedes forzar Español o English manualmente (se guarda en `storage.local` como `bpLocale`).

Para añadir otro idioma: crea `_locales/<codigo>/messages.json` copiando las claves de `_locales/en/messages.json`, traduce los `message` (respetando `$1`, `$2`), y ejecuta `pnpm build:locales` para regenerar `locales.js` (bundle usado por content scripts y páginas). `pnpm test` verifica paridad de claves y placeholders entre todos los idiomas.

## Instalación en Firefox

1. Abre `about:debugging#/runtime/this-firefox`.
2. Pulsa **Cargar complemento temporalmente** y selecciona `manifest.json`.

Para empaquetarlo como XPI:

```bash
pnpm build:xpi
```

Genera `dist/bookmarks-path-plox-<version>.xpi` con solo los archivos de la extensión (sin `tests/`, `tools/`, `package.json`, `pnpm-lock.yaml` ni `.gitignore`). Para AMO, firma el paquete y cambia el `id` de `browser_specific_settings.gecko` por uno propio. Requiere Firefox 112+.

### Actualizaciones (GitHub, fuera de AMO)

El repo incluye `updates.json` y `browser_specific_settings.gecko.update_url` apuntando a este repo, más un workflow `.github/workflows/release.yml` que construye y adjunta el XPI al crear un tag `v*`.

**Importante:** GitHub por sí solo no autoactualiza la extensión. Para que Firefox actualice un XPI instalado fuera de AMO, el XPI debe estar **firmado** y el `updates.json` debe publicar la versión correcta con su `update_link`. La instalación temporal (`about:debugging`) nunca se autoactualiza. Si no se firma/publica con ese flujo, la actualización es manual (descargar el nuevo XPI).

## Restricciones de Firefox

Firefox bloquea por seguridad la inyección de content scripts en determinados dominios y páginas (`extensions.webextensions.restrictedDomains`), entre ellos `addons.mozilla.org`, `accounts.firefox.com`, `support.mozilla.org` y `sync.services.mozilla.com`, además de páginas internas como `about:addons`, `about:debugging`, la vista de lectura o el visor de PDF. En esas páginas **ninguna extensión** puede mostrar la etiqueta flotante; no es un fallo de permisos de la extensión. El panel lateral de búsqueda y los ajustes siguen funcionando con normalidad.

## Estructura

```text
.
├── _locales/                  # Cadenas traducidas (es/en)
├── icons/                     # Iconos de la extensión (SVG + PNG)
├── src/
│   ├── background.js          # Índice de marcadores y mensajes runtime
│   ├── bookmark-index.js      # Módulo puro: normalización, índice, búsqueda
│   ├── content.js             # Etiqueta y panel de rama en Shadow DOM
│   ├── i18n.js                # Selector de idioma y helper de traducción
│   ├── locales.js             # Bundle generado desde _locales (no editar a mano)
│   ├── settings.js            # Ajustes y coordenadas, compartido
│   ├── options/               # Página de ajustes
│   ├── popup/                 # Popup de la barra de herramientas
│   └── sidebar/               # Panel lateral de búsqueda y ramas
├── tests/                     # Pruebas con node --test
├── tools/                     # Scripts de desarrollo (locales, empaquetado XPI)
├── manifest.json
├── package.json
└── pnpm-lock.yaml
```

Solo `manifest.json`, `_locales/`, `icons/` y `src/` forman la extensión en tiempo de ejecución. `tools/`, `tests/` y los archivos de paquete son solo de desarrollo.

## Desarrollo

Gestor de paquetes: **pnpm** (versión fijada en `packageManager`, `pnpm@11.20.0`).

```bash
pnpm install
pnpm build:locales   # regenera locales.js si cambias _locales
pnpm test
```

Sin dependencias externas: JavaScript estándar y CSS nativo; `pnpm test` ejecuta `node --test "tests/*.test.mjs"` (funcionales + auditoría de seguridad: allowlist de permisos/manifiesto, sin egreso de red/código remoto, solo lectura de marcadores, `innerHTML` estático, sin deps runtime).

El workflow `.github/workflows/ci.yml` ejecuta además `pnpm install --frozen-lockfile`, verificación de `src/locales.js`, `web-ext lint` y `pnpm audit --prod` en cada PR/push. Ver `SECURITY.md`.

## Licencia

[AGPL-3.0-only](https://www.gnu.org/licenses/agpl-3.0.html) — texto completo en `LICENSE`.
