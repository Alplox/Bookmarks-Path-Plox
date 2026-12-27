# Security Policy

## Project security goals

Bookmarks Path Plox is a read-only, transparent Firefox extension.

- No bookmark write operations.
- No telemetry, analytics, or external server contact.
- Minimal permissions: `bookmarks` and `storage` only.
- No runtime dependencies and no remote code execution.

## Supported version

Only the latest version on the `main` branch is supported.

## Reporting a vulnerability

Please do not open a public issue for a suspected security vulnerability.

Use GitHub's private vulnerability reporting / Security Advisory flow for this repository if it is enabled. If it is not enabled, contact the maintainer through the repository owner profile and include:

- affected version/commit
- reproduction steps or proof of concept
- expected impact
- suggested fix (if available)

## What counts as a security issue here

- Any bookmark write API usage (`create`, `move`, `update`, `remove`, `removeTree`)
- Any new permission or host permission beyond the documented allowlist
- Any external network request or data exfiltration
- Remote code loading/evaluation (`eval`, `new Function`, remote imports/scripts)
- Unsafe HTML injection with bookmark/user-controlled data
- Dependency or CI supply-chain changes that weaken verification

## Verification

Security checks run locally and in CI:

- `pnpm install --frozen-lockfile`
- `pnpm build:locales` (must leave no diff in `src/locales.js`)
- `pnpm test` (includes `tests/security.test.mjs`)
- `web-ext lint`
- `pnpm audit --prod`

The audit enforces the manifest permission allowlist, blocks network-egress patterns in runtime source, blocks bookmark write APIs, restricts `innerHTML` to static SVG constants, and checks that no runtime dependencies/install scripts are added.
