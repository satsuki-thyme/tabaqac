# Changelog

## Unreleased

- Reuse one watcher for Windows paths that differ only in case. Preserve the spelling used for file access, missing references, and distinct link targets.
- Fix Windows integration test startup and workspace-path checks. Capture per-test outputs and verify directory links, nested settings with Undo, and user file associations in the real editor.

- Apply a single response to the latest reload while a parent-settings prompt is open and its dependencies are unchanged. Prompt again when the dependencies change.
- Match nearby indentation when inserting nested settings and align the closing braces. Preserve comments and editor Undo.

## 0.1.0 — development, 2026-11-11

Independent tabaqac development identity; requested publisher `satsuki-thyme` remains unverified.

- Shared JSONC parser for configuration, local extends and HTTPS extends; comments and trailing commas allowed, malformed values rejected.
- Per-directory selection: tabaqac.jsonc, tabaqac.json, then legacy tabaqa.json.
- Preserved hierarchy, root stop, direct/extends priority and language-key merge semantics.
- Minimal JSONC edits for language blocks preserve comments around unrelated settings, with document version/dirty checks.
- Awaited workspace writes, preflight, best-effort rollback, conflict blocking, reload command, watched dependencies and serialized jobs.
- Local schema and language associations, fixed failure propagation, isolated test runner and deterministic legacy fixtures.
- Original MIT license preserved; automatic Marketplace publishing removed from the workflow.

Stage 4 corrections (2026-11-11):

- Preserve comments inside ordinary object/array settings and nested language values while retaining replacement semantics.
- Check observed disk changes and expected values around local edits; do not save an observed concurrent user edit.
- Handle response errors while draining failed or redirected HTTPS responses.
- Expand isolated host scenarios and retain failure evidence, including an explicit intentional-assertion marker.
- Exclude development test/verification reports from planned packaging.

Stage 4 development acceptance is complete. The network-disconnected editor test remains unrun. Publisher verification, formal VSIX packaging, installation into a normal environment, and Marketplace publication remain on hold. See [MGMT.md](MGMT.md).

## Origin

Forked from kalimahapps/tabaqa 0.0.12 at bbc25d0a0316f1976414fdf87e51a036954bc36c. Refer to upstream history for earlier changes.
