## Summary

- 

## Security checklist

- [ ] No new permissions (`manifest.json` permissions/host_permissions unchanged or explicitly justified)
- [ ] No bookmark write APIs (`create/move/update/remove/removeTree`)
- [ ] No external network calls / telemetry / remote code
- [ ] No new runtime dependencies and no install scripts
- [ ] No `innerHTML`/`outerHTML`/`insertAdjacentHTML` (DOM APIs only; SVG via DOMParser from static constants)
- [ ] User-visible strings updated in all `_locales/*/messages.json` when applicable
- [ ] `pnpm test` passes

## Sensitive changes (if any)

Describe any change touching `manifest.json`, background/content scripts, messaging, storage keys, or build/package files.
