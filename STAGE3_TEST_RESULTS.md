# 工程3 自動検証記録

2026-11-11（Asia/Tokyo）。単体・模擬APIの結果と、実ホストの受入を区別する。

## 最終のコンパイル・83件の自動試験

```text
npm warn Unknown env config "http-proxy". This will stop working in the next major version of npm.

> tabaqac@0.1.0 pretest
> npm run compile

npm warn Unknown env config "http-proxy". This will stop working in the next major version of npm.

> tabaqac@0.1.0 compile
> tsc -p tsconfig.json && tsc-alias -p tsconfig.json


> tabaqac@0.1.0 test
> mocha --ui tdd "dist/test/unit/**/*.test.js"



  Settings application
    ✔ preserves unrelated values and language keys; no global copying
    ✔ empty and unchanged inputs do not write or delete stale keys
    ✔ unknown key after a valid key prevents all writes
    ✔ dirty/readonly output and cancelled generation prevent writes
    ✔ awaits every write, rolls back in reverse and removes initially absent keys
    ✔ detects a rejected update that had already written
    ✔ rollback failure and simultaneous user edits remain visible
    ✔ failed language save with a dirty buffer is reported as unrestored
    ✔ does not overwrite a value changed between plan and write

  Reload serialization
    ✔ rapid requests coalesce and an old remote response cannot start an apply
    ✔ dispose cancels pending work

  JSONC input contracts
    ✔ all comments, trailing commas, escaped strings and Unicode survive
    ✔ reject invalid syntax ""
    ✔ reject invalid syntax "// only"
    ✔ reject invalid syntax "/* only */"
    ✔ reject invalid syntax "{"
    ✔ reject invalid syntax "{\"a\":1} {}"
    ✔ reject invalid syntax "{'a':1}"
    ✔ reject invalid syntax "{a:1}"
    ✔ reject invalid syntax "{\"a\":0x11}"
    ✔ reject invalid syntax "{\"a\":NaN}"
    ✔ reject invalid syntax "{\"a\":Infinity}"
    ✔ reject invalid syntax "﻿﻿{}"
    ✔ reject invalid type null
    ✔ reject invalid type []
    ✔ reject invalid type {"root":1}
    ✔ reject invalid type {"extends":""}
    ✔ reject invalid type {"extends":false}
    ✔ reject invalid type {"settings":null}
    ✔ reject invalid type {"settings":[]}
    ✔ reject invalid type {"settings":{"[js]":1}}
    ✔ reject invalid type {"$schema":false}
    ✔ optional fields, metadata, unknown fields and duplicate keys
    ✔ shallow object/array replacement, false/null and language key merging
    ✔ prototype-like keys remain data and do not pollute objects
    ✔ diagnostics redact query values and credentials

  Discovery and inheritance
    ✔ file priority combination 1
    ✔ file priority combination 2
    ✔ file priority combination 3
    ✔ file priority combination 4
    ✔ file priority combination 5
    ✔ file priority combination 6
    ✔ file priority combination 7
    ✔ invalid higher priority does not fall back
    ✔ child legacy beats parent new; direct beats extends; root stops
    ✔ raw extends wrapper is not recursively interpreted
    ✔ missing dependency is traced and recovers when created
    ✔ output self-reference including symlink is rejected
    ✔ HTTPS query uses shared JSONC parser; failure rejects whole candidate
    ✔ backslashes resolve relative to declaring .vscode; absolute paths retained
    ✔ watch plan detects missing .vscode without recursive root monitoring
    ✔ parent-only and empty selection are distinct
    ✔ existing level 0 fixture
    ✔ existing level 1 fixture
    ✔ existing level 2 fixture
    ✔ existing level 2-1 fixture
    ✔ existing level 3 fixture

  Extension host adapter (simulated API; real host acceptance is separate)
    ✔ constructor does not load; start is idempotent; parent consent is remembered
    ✔ parent consent No makes no writes
    ✔ parent consent dismiss makes no writes
    ✔ new parent dependency asks again; removing local config asks again
    ✔ create/change/delete events reselect names, and invalid selected input keeps bytes (424ms)
    ✔ creation of previously absent .vscode switches watchers (121ms)
    ✔ missing extends recovery is watched; unused watchers are disposed (118ms)
    ✔ original extension blocks writes even when not active and resumes after removal (115ms)
    ✔ dirty, invalid output and unregistered settings prevent all writes
    ✔ apply failure rolls back and stops automatic retry until explicit reload (161ms)
    ✔ deleting and recreating .vscode is detected by its parent watcher (226ms)
    ✔ dispose closes all watchers

  HTTPS transport
    ✔ UTF-8 split across chunks is decoded only after concatenation
    ✔ follows relative HTTPS redirect
    ✔ rejects status
    ✔ rejects network
    ✔ rejects aborted
    ✔ rejects downgrade
    ✔ rejects loop
    ✔ total timeout also covers missing headers
    ✔ already aborted request never opens a connection

  Language block comment preservation
    ✔ single and compound language blocks keep unrelated comments and values
    ✔ saved multi-folder workspace targets settings only and supports rollback
    ✔ dirty documents are never edited or saved
    ✔ an observed concurrent edit is left unsaved
    ✔ awaits edit and save, rejects refused edits and failed save


  83 passing (1s)


```

## 失敗検出の確認

`npm run test:failure-signal`：成功。意図的不一致を別プロセスで実行し、Mochaの1 failureおよびexit 1を確認した。

## 実ホストの試行（テスト本体は未実行）

```text
npm warn Unknown env config "http-proxy". This will stop working in the next major version of npm.

> tabaqac@0.1.0 test:integration
> npm run compile && node ./dist/test/run-test.js

npm warn Unknown env config "http-proxy". This will stop working in the next major version of npm.

> tabaqac@0.1.0 compile
> tsc -p tsconfig.json && tsc-alias -p tsconfig.json

- Resolving version...
✔ Validated version: 1.90.0
- Found at https://update.code.visualstudio.com/1.90.0/linux-x64/stable?released=true
✔ Found at https://update.code.visualstudio.com/1.90.0/linux-x64/stable?released=true
- Downloading (137.26 MB)
✔ Downloaded VS Code into /workspace/scratch/3ff654c0e1e2/tabaqac-stage/.vscode-test/vscode-linux-x64-1.90.0
[66:1111/030507.397559:ERROR:bus.cc(407)] Failed to connect to the bus: Failed to open socket: Operation not permitted
[66:1111/030507.890102:ERROR:ozone_platform_x11.cc(244)] Missing X server or $DISPLAY
[66:1111/030507.890133:ERROR:env.cc(257)] The platform failed to initialize.  Exiting.
Exit code:   1
Failed

```

画面サーバーがなく起動できなかった。作業用Xvfbもソケット作成が制限され起動不可。通常環境へのインストールはしていない。

## 静的確認

- manifest/lockのname・version・engineが一致。既存locked依存は変更なし、jsonc-parser 3.3.1のみproduction追加。
- LICENSEは原本とバイト同一。
- tsc --listFilesOnlyに `.backup-` ファイルなし。配布物内部と実ホストでの補完・診断は未確認。
- npm ci成功。既存eslint関連のpeer/deprecation警告あり。依存の一括更新や脆弱性監査は実施していない。
