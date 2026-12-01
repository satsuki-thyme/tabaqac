# tabaqac

An independent fork of [kalimahapps/tabaqa](https://github.com/kalimahapps/tabaqa), providing inherited VS Code settings with JSONC input.

**Development version 0.1.2.** Stage 4 development acceptance is complete. The development manifest uses `satsuki-thyme.tabaqac`. The manifest publisher is an unverified Marketplace identity. A VSIX for local installation can be built from this source.

## Configuration files

In each directory, look inside `.vscode` and select exactly one existing file:

1. `tabaqac.jsonc` (recommended for new configurations)
2. `tabaqac.json`
3. `tabaqa.json` (legacy compatibility)

These names all accept ordinary JSON, `//` comments, `/* block comments */`, and trailing commas in objects and arrays. Trailing commas are explicitly allowed by this project. JSON5 syntax, empty input, and comment-only input are rejected. `{}` is valid and does not remove existing settings.

Co-located files are not merged. If the selected file is invalid, the entire read fails; a lower-priority file is not used as a fallback. `tabaqa.jsonc` is not discovered automatically.

```jsonc
{
  // Stop searching after this directory.
  "root": true,
  "extends": [
    "../shared-settings.jsonc",
    "./editor.jsonc",
    "https://example.com/highlight.json",
  ],
  "settings": {
    "editor.tabSize": 2,
    "[markdown]": {
      "editor.wordWrap": "on",
    },
  },
}
```

The referenced file contains a **raw VS Code settings object**, not another tabaqac wrapper:

```jsonc
{
  "editor.insertSpaces": true,
  "[markdown]": { "editor.renderWhitespace": "none" },
}
```

`root`, `extends`, `mergeObjects`, and `settings` are optional. If present, `root` must be boolean, `settings` must be an object, and `extends` must be a nonblank string or an array of nonblank strings. Language blocks must also be objects. Unknown wrapper fields are ignored with an output-channel warning; the schema additionally flags them while editing. `$schema` is metadata and is not applied as a setting.

## Inheritance and references

Search starts at the first workspace folder and proceeds upwards. The selected file with `root: true` is included, then stops the search. Priority is:

`child settings > child extends > parent settings > parent extends`

Use `"extends": "./common.jsonc"` for a single reference. An array may mix local paths and HTTPS URLs. References are read from top to bottom. For conflicts, later references override earlier ones, and direct `settings` override every reference in the same file. `"extends": []` adds no references. Repeated references are applied at each listed position. Declare `extends` once per configuration file. If the key appears twice, the error points to the second occurrence and suggests an array.

By default, object and array values are replaced as units. Language blocks such as `[javascript]` or `[javascript][typescript]` merge their immediate setting keys. A child's legacy filename still takes precedence over a parent's new filename.

Local `.json` and `.jsonc` references may be relative or absolute; relative paths are resolved from the declaring `.vscode` directory. References to the output settings file, including resolved aliases, are rejected. Referenced wrappers are not recursively expanded.

tabaqac compares watcher and dependency paths without case on Windows and uses the original spelling for file access. Each declared local reference is watched, including a missing file or a file that failed to load. Resolved symbolic link targets are watched as well. Windows directories with per-directory case sensitivity enabled are unsupported. On Linux, comparison preserves case.

HTTPS URL pathnames must end in `.json` or `.jsonc`; query strings are supported. Requests have a 15-second total timeout and follow at most five HTTPS redirects. Non-200 responses, network errors, truncated responses and HTTP URLs fail the entire read. Query values and credentials are hidden in diagnostics. URL data is refreshed by `tabaqac: Reload Settings` or an input-file reload; there is no periodic polling.

When settings exist only in parents, tabaqac asks before applying them. An answered prompt applies to the same parent dependency graph for the session. Changing the graph or deleting a local configuration asks again. If the same parent dependencies are reloaded while the prompt is open, the response applies to the latest load. Selecting No or dismissing the prompt keeps the current settings.

## Opt-in object merging

Use `mergeObjects` in a tabaqac configuration file to combine the immediate entries of selected object settings:

```jsonc
{
  "extends": ["./shared-highlight.jsonc", "./project-highlight.jsonc"],
  "mergeObjects": ["highlight.regexes"],
  "root": true,
}
```

This keeps distinct rule names from both files. When the same rule name occurs twice, the later reference replaces that entire rule. Direct `settings` in the same file have highest priority for any rule names they specify. Nested objects and arrays inside a rule are replaced with the winning rule's value.

List exact setting keys as strings with no whitespace. An empty list has the same effect as omitting the field. The list applies within the declaring configuration file, including its references and direct settings. Each parent can opt in for its own references, and the existing child-over-parent rules still apply between directories. At this layer a scalar, array or null replaces a previous object, and an object after such a replacement starts afresh. Language blocks keep their existing merge behavior.

## Applying settings and failure handling

The complete input graph is parsed and validated before any setting is applied. Read failures leave the output and last successful result unchanged. Newly created, changed and deleted candidates and local references trigger a reload, including higher-priority files that did not previously exist. Old asynchronous reads cannot start a newer apply.

Creation of a missing output uses `WorkspaceConfiguration.update`, explicitly targeting Workspace. Updates to existing output patch the affected JSONC settings, including scalars. They use a guarded `WorkspaceEdit` and awaited save for ordinary UTF-8 files. For files with a UTF-8 BOM, a checked file replacement preserves the BOM even if the editor holds an earlier encoding. Such writes appear as external file changes in the editor. The resolved value of each ordinary setting replaces its current Workspace value. Object entries removed from the inputs are removed from that value, including when `mergeObjects` is used. Existing comments, including comments inside changed or removed subtrees, are retained. Document dirtiness, version, text, the expected value and observed disk contents are checked before editing and saving. This means `.vscode/settings.json` in a single-folder window, or the saved `.code-workspace` settings in a multi-folder window. Only the first folder supplies the configuration graph. Global settings are not written. Unsaved/unsupported workspaces, dirty output documents, invalid output JSONC, and detectable registration or permission problems block the apply.

Only supplied keys are updated. Existing unrelated language keys are included in the merged block; values from Global are not copied wholesale. Removing an input key, or removing all inputs, does **not** delete previously applied output keys.

Writes are awaited and serialized. If a write fails, completed changes are rolled back in reverse order when their current values still match this operation. Concurrent changes are not overwritten. Incomplete rollback is reported, and automatic retries stop until you review the settings and run the reload command. The VS Code API is not an atomic multi-key transaction.

The output is not regenerated as a complete JSON document. Unit tests cover top-level, language, nested object and array comments, duplicate keys and removal. Comments belonging to removed values may remain adjacent to the edited value. A line is removed when deleting its code makes it empty. Existing blank lines are preserved where possible, and applying the same settings again leaves the output bytes unchanged. When an insertion expands a nested setting across several lines, the editor uses the surrounding indentation and keeps the closing delimiter aligned with the containing line. A concurrent edit observed during an asynchronous guard is left unsaved for review. These checks cannot make external file writes and VS Code saves atomic. Stage 4 checked saves, Undo, concurrent edits and partial rollback on both tested Windows hosts. Input comments are not copied to the output.

## Migration and coexistence

Existing `tabaqa.json` files can stay in place. There is no bulk rename or automatic conversion. You can introduce `tabaqac.jsonc` alongside the legacy file; the new file wins in that directory.

If `KalimahApps.tabaqa` is visible in the extension host, tabaqac refuses to write even if the original extension is not active yet. Disable the original for that workspace and reload the window if necessary. tabaqac never disables or uninstalls it for you. Detection across other extension hosts, Remote and Web is not a guaranteed global lock; initial acceptance targets local desktop VS Code.

The three discovered filenames are associated with `jsonc` and the bundled `schema.json`. Arbitrary referenced `.jsonc` files use their normal language mode; an arbitrary referenced `.json` can still require manually selecting JSON with Comments. No global `.json` association is changed. An explicit old `$schema` in your file may override or interfere with the bundled schema; remove or change it yourself if you want the new editing support. It is not rewritten automatically.

## Development and tests

```sh
npm ci
npm test
npm run test:failure-signal
npm run test:integration
```

`npm test` compiles and runs parser, loader, transport, application, queue, watcher and simulated-host tests. The original five fixture expectations are preserved. The URL fixture is frozen from [kalimahapps/configs at 3e8cc0b61707efd10cf926329bc480cdb58a910d](https://github.com/kalimahapps/configs/blob/3e8cc0b61707efd10cf926329bc480cdb58a910d/.vscode/settings.json), rather than fetched from mutable `main` during tests. Legacy suite sources remain for reference; the active real-host suite is `src/test/suite/extension.test.ts`.

The failure-signal check deliberately runs a mismatching assertion in a separate Mocha process and requires exit code 1. Integration tests create a disposable workspace, user-data directory and extensions directory. They do not install the old four unrelated Marketplace extensions or alter source sample settings. The default VS Code version is 1.90.0. To check another version, set `TABAQAC_TEST_VSCODE` (for example, PowerShell: `$env:TABAQAC_TEST_VSCODE="stable"`). Linux requires a working graphical session or a permitted X server. Stage 4 also supports `TABAQAC_TEST_CASE=workspace` and `empty`; `TABAQAC_KEEP_TEST_DATA=1` retains successful test data, and failed runs always retain their isolated workspace, profile and logs. `TABAQAC_TEST_EXECUTABLE` can point to an already extracted, version-verified test VS Code binary. `TABAQAC_TEST_INJECT_FAILURE=1` deliberately fails inside the real host; the `intentional-failure-reached.txt` marker and `host-results.json` distinguish this from a launch failure. See [STAGE4_ACCEPTANCE.md](STAGE4_ACCEPTANCE.md) for Windows commands and the additional network-disconnected check.

On November 30, 2026, the Windows follow-up passed 133 unit and simulated-host tests and 54 real-host tests across VS Code 1.90.0 and 1.148.0. The earlier empty-window and deliberate real-host failure checks passed on both versions. The three discovered filenames were accepted using real-editor checks with schema downloading disabled and integrity checks on the prepared kit. Operation with the Windows guest disconnected from the network remains untested. See [the stage 4 results](STAGE4_TEST_RESULTS.md).

`jsonc-parser` 3.3.1 is a fixed production dependency. CommonJS and VS Code `^1.90.0` are retained. To build a local VSIX with Node.js 20 or later, run `npm ci --legacy-peer-deps` followed by `npm run package`. This runs the pinned VS Code packaging tool and compiles the extension. To try it in isolation, run `code --user-data-dir <empty-profile-dir> --extensions-dir <empty-extensions-dir> --install-extension tabaqac-0.1.2.vsix`, then use the same directory flags to open a test workspace. The workflow only builds/tests; there is no publishing job. Existing-file backups are excluded from TypeScript, test discovery, normal Git additions, and the planned VSIX contents; retain the backups.

## Origin and license

Derived from tabaqa 0.0.12, baseline commit `bbc25d0a0316f1976414fdf87e51a036954bc36c`.

MIT license. The original `LICENSE` and **Copyright (c) 2023 Kalimah Apps** are retained without modification. Upstream names in attribution, dependency names and sample user settings are not mechanically renamed.

Technical references: [VS Code JSON editing](https://code.visualstudio.com/docs/languages/json), [VS Code configuration API](https://code.visualstudio.com/api/references/vscode-api#WorkspaceConfiguration), [Microsoft jsonc-parser](https://github.com/microsoft/node-jsonc-parser).
