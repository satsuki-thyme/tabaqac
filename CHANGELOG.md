# Changelog

## 0.1.0 — development, 2026-11-11

Independent tabaqac development identity; requested publisher `satsuki-thyme` remains unverified.

- Shared JSONC parser for configuration, local extends and HTTPS extends; comments and trailing commas allowed, malformed values rejected.
- Per-directory selection: tabaqac.jsonc, tabaqac.json, then legacy tabaqa.json.
- Preserved hierarchy, root stop, direct/extends priority and language-key merge semantics.
- Minimal JSONC edits for language blocks preserve comments around unrelated settings, with document version/dirty checks.
- Awaited workspace writes, preflight, best-effort rollback, conflict blocking, reload command, watched dependencies and serialized jobs.
- Local schema and language associations, fixed failure propagation, isolated test runner and deterministic legacy fixtures.
- Original MIT license preserved; automatic Marketplace publishing removed from the workflow.

Not released. Real-host acceptance, output-comment acceptance, formal publisher verification and packaging remain open. See MGMT.md.

## Origin

Forked from kalimahapps/tabaqa 0.0.12 at bbc25d0a0316f1976414fdf87e51a036954bc36c. Refer to upstream history for earlier changes.
