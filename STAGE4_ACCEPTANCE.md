# 工程4の隔離Windows受入手順

2026-11-30更新。T01の登録キー、T18の通知、T19の書式、T26の切替、T27の最低版補完については観測記録を参照する。次に手で操作するのはT27の回線遮断試験。以下の手順1〜4は、該当する実装や条件が変わった場合の再現用。[最新の要件別判定](STAGE4_TEST_RESULTS.md)

## T27　隔離Windowsで行う操作

試験済みの開発版と専用VS Code 2版を含む転送用フォルダは `C:\Users\camellia\AppData\Local\Temp\t27-guest-uBEtf1`。フォルダを丸ごと隔離Windowsの `C:\T27` へコピーする。TEMPからなくなった場合は、検証に使ったWindows上で拡張本体ルートから `node .\test-results\stage4-2026-11-30\offline\prepare.cjs` を実行し、表示された新しいフォルダを使う。[キットの手順と期待値](test-results/stage4-2026-11-30/offline/MANUAL.md)

1. ゲストで `C:\T27` を開き、手順書の `-VerifyOnly` を実行する。ゲストだけを外部回線から切り離し、その状態を記録する。
2. 手順書の `-Version 1.90.0` で起動する。「ヘルプ → バージョン情報」で版を確かめる。新規プロファイルで開く3名の各タブを順に選ぶ。
3. 右下が **JSON with Comments** で、コメントと末尾カンマに診断が出ないことを確認する。先頭の「{」の直後に空行を作り、オブジェクト直下のプロパティ名の位置にカーソルを置き、`Ctrl+Space` で **extends** が候補に出ることを確認する。`root` の値を `true` から `"wrong"` にするとboolean型の診断が現れ、`true` に戻すと消えることを確認する。「問題」は `Ctrl+Shift+M` で開ける。
4. 試験ウィンドウを閉じ、同じ回線状態で `-Version 1.148.0` を起動して3名を確認する。版×ファイル名ごとに下の1行と、各版の `offline-start.json`、画面記録を保存する。結果を確認できない欄は「未確認」と記入する。

| 実行版 | ファイル名 | 言語表示 | extends候補 | rootの型診断 → trueに戻した後 | 末尾カンマの診断 |
|---|---|---|---|---|---|
| 1.90.0 | tabaqac.jsonc |  |  |  |  |
| 1.90.0 | tabaqac.json |  |  |  |  |
| 1.90.0 | tabaqa.json |  |  |  |  |
| 1.148.0 | tabaqac.jsonc |  |  |  |  |
| 1.148.0 | tabaqac.json |  |  |  |  |
| 1.148.0 | tabaqa.json |  |  |  |  |

T01の4/5と固定52キー、T18の質問と出力、T19の保存・Undo、T26の確認済み切替は再実行不要。T19の字下げは保存画像で判断できる。[編集前](test-results/stage4-2026-11-30/editor/1.90.0-m5geym/T19-before.png)・[保存後](test-results/stage4-2026-11-30/editor/1.90.0-m5geym/T19-saved.png)

## 1. 実行前提

Windowsでコマンドを実行でき、同じ環境のVS Codeウィンドウを操作できることを最初に確認する。モデル名やWorkモードの選択だけでWindows環境が用意されるとはみなさない。

- 対象はローカルの現行 tabaqac と照合した隔離作業用コピー。試験対象は integration-source.json のパスとSHA-256で特定する。
- OS、Node/npmの版、対象ルート、コピー元と対象ファイルのハッシュを記録する。通常プロファイル、通常のextensions、普段の設定ファイルを試験先に指定しない。
- runnerが作成する新規一時workspace・user-data・extensionsで動かす。テスト用VS Codeは専用ダウンロードを用い、通常環境へ拡張をインストールしない。
- 実機・自動試験環境がない場合はこの前提で停止し、I/Mを未実施のまま記録する。Linuxの代替結果をWindowsの合格として記載しない。

以下は隔離作業用コピーで必要な試験を再現する手順。Windows PowerShellでは npm.cmd を使う。run-test.ts が子プロセス用の ELECTRON_RUN_AS_NODE と VSCODE_* を取り除く。

```powershell
if ([Environment]::OSVersion.Platform -ne 'Win32NT') { throw 'Windowsが必要です' }
if (-not [Environment]::UserInteractive) { throw '操作可能なデスクトップを確認してください' }
node --version
if ($LASTEXITCODE -ne 0) { throw 'Nodeを確認してください' }
npm.cmd --version
if ($LASTEXITCODE -ne 0) { throw 'npmを確認してください' }

# この独立PowerShellの試験用変数だけを初期化する。
Remove-Item Env:TABAQAC_TEST_EXECUTABLE -ErrorAction SilentlyContinue
Remove-Item Env:TABAQAC_TEST_INJECT_FAILURE -ErrorAction SilentlyContinue
$env:TABAQAC_KEEP_TEST_DATA = '1'

npm.cmd ci --ignore-scripts --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { throw '依存導入に失敗' }
npm.cmd test
if ($LASTEXITCODE -ne 0) { throw '単体試験に失敗' }
npm.cmd run test:failure-signal
if ($LASTEXITCODE -ne 0) { throw '単体の故障検出に失敗' }
```

`UserInteractive` はGUIが正常に使えることの十分条件ではない。実際に開いた隔離VS Codeの画面とhost-started.jsonを確認する。

## 2. 1.90.0と実行時安定版の自動統合試験

```powershell
foreach ($testVersion in @('1.90.0', 'stable')) {
  $env:TABAQAC_TEST_VSCODE = $testVersion
  foreach ($testCase in @('folder', 'workspace', 'empty')) {
    $env:TABAQAC_TEST_CASE = $testCase
    npm.cmd run test:integration
    if ($LASTEXITCODE -ne 0) { throw "統合試験停止: $testVersion / $testCase" }
  }
}
```

- `stable` で実行時の安定版を要求する。2026-11-29はMicrosoftの配布一覧とhost-started.jsonで1.148.0を確認。将来の実行では再取得して照合する。
- 各実行について、ログ全体・外側終了コード・`Test workspace, profile and logs retained:` の絶対パスを記録する。`host-started.json` の `version` / `platform` / `scenario` / `injected` を確認する。Windowsの `platform` は `win32`。1.90.0は実行版の一致を確認する。
- 安定版の3シナリオが同一の具体的な版で動いたことを確認する。途中で版が変わった場合、確認した版番号をTABAQAC_TEST_VSCODEに固定し、同じ版の組をそろえる。`stable` という文字列だけで版を記録しない。
- この版のsuiteはfolderが15件、workspaceが12件、emptyが1件。`host-results.json` で期待する各テスト名と `status: pass`、failures=0、statsの件数・失敗0・pending0を確認する。テスト数だけでも終了コードだけでも合格にしない。
- 証拠がない場合は「未実施」または「証拠不足」。起動失敗と、実行されたassertの失敗を分ける。hookや保存処理で失敗した場合も隠さない。
- `TABAQAC_TEST_EXECUTABLE` は指定版を上書きし得るため、上の通常手順では消している。既存の専用試験バイナリを使うときだけ絶対パスを明示し、実際の版と専用profileを確認する。

## 3. 実ホストの意図的失敗の伝播

上の通常実行でホスト到達を確認してから、1.90.0と確認済み安定版で実施する。以下のRead-Hostには直前のhost-started.jsonで実際に確認した安定版の番号を入力する。

```powershell
$stableVersion = Read-Host 'host-started.jsonで確認した安定版番号'
if ($stableVersion -notmatch '^\d+\.\d+\.\d+$') { throw '具体的な版番号が必要です' }
try {
  foreach ($testVersion in @('1.90.0', $stableVersion)) {
    $env:TABAQAC_TEST_VSCODE = $testVersion
    $env:TABAQAC_TEST_CASE = 'folder'
    $env:TABAQAC_TEST_INJECT_FAILURE = '1'
    npm.cmd run test:integration
    $testExit = $LASTEXITCODE
    Write-Host "Intentional failure exit: $testVersion / $testExit"
    if ($testExit -eq 0) { throw '意図的失敗が終了コードに伝わっていません' }
  }
} finally {
  Remove-Item Env:TABAQAC_TEST_INJECT_FAILURE -ErrorAction SilentlyContinue
}
```

上の非ゼロ判定だけでは合格にしない。両版について次のすべてを照合する。

1. host-started.jsonがwin32、期待した具体的な版、folder、injected=true。
2. intentional-failure-reached.txtに `assertion reached` がある。
3. host-results.jsonのfailures=1、意図したテスト1件がfailで、そのmessageが `TABAQAC_INTENTIONAL_FAILURE` を含む。別のhook失敗や起動失敗でないこと。
4. 外側プロセスが非ゼロ終了し、その終了コードとログを保存している。

## 4. 出力前後の証拠

正本のfolder/workspace試験は各setupの完了時とteardownで、試験用ルートの evidence/<試験名>/ に input・output・global・second の前後を保存する。不在なら absent.txt を残す。dirty試験のafterには後片付けの保存を含む。folderでは output-link.json、editor-undo.json、arbitrary-extends.json に追加条件の観測も保存する。試験途中の状態や画面の目視は別に記録する。

| 保存する証拠 | 内容 |
|---|---|
| 実行識別 | 実行日時・OS・具体的VS Code版・scenario・入力/出力の正確なパス・T番号 |
| 入力 | 選択された設定、親の候補、extends先。URLは必要な固定参照と取得条件。認証値は出さない |
| 出力前後 | folderなら.vscode/settings.json、workspaceなら.code-workspace。存在しなかった場合も状態を明記 |
| 影響範囲 | 隔離Globalのuser-data/User/settings.json、2つ目のfolderのsettings.jsonの前後 |
| 不正入力・適用失敗 | バイト一致/不一致、復旧済み/未復旧、画面通知・Outputの原因。未保存bufferとディスクを分ける |
| 編集支援・Undo | 操作順、言語ID、補完・診断、Undo前後の値・コメント・dirty状態。自動assertと手動観察を分ける |

証拠コピーはテスト用データの採取であり、開発ファイル更新時の改名バックアップの代わりではない。取得できなかった証拠は未確認と記録する。

## 5. 要件ごとの受入観点（元の試験設計）

次表は全体の設計。次回の実施対象は冒頭の残項目から選ぶ。すべて隔離workspace/profile/extensionsで実施する。通常のextensionsや利用者設定を操作しない。T01〜T34はU/I/M/Pを分け、期待値を満たした範囲だけを合格にする。

| 対象 | 手順と期待値 |
|---|---|
| T01 既存fixture | 既存5階層の期待値は変更しない。単体では合格済み。実ホストでは必要な第三者設定の登録も含めて別に確認する。 |
| T09/T11/T14 Windows | ドライブ絶対パス、逆スラッシュ、大小文字差、出力自己参照・別表記を試す。宣言元`.vscode`基準と自己参照拒否を維持する。 |
| T13 HTTPS | 固定の原資料URL、query、redirect、404、途中切断、timeoutを実ホストのネットワークで確認する。失敗時は出力バイトが不変。固定URLと制御サーバーの最新結果は検証記録を参照する。 |
| T15/T16 親と監視 | 親の候補、`.vscode`自体、外部extendsを作成・変更・削除・再作成する。rootやextendsを切り替え、必要な再読込と不要watcherの解放を確認。自動試験が扱うローカル候補/外部ファイル以外を補う。 |
| T17 連続更新 | 保存連打と遅いURL応答を組み合わせる。古い読込結果で新しい結果を上書きしない。 |
| T18 親のみ | 親にだけ設定を置き、Yes、No、閉じるを別セッションで確認。No/閉じるは無変更。依存関係変更・ローカル削除後は再確認する。 |
| T19/T20 コメント・Undo | 通常object、配列、言語ブロック内objectにコメントを置く。変更・追加・削除でコメントと無関係な値を保持する。削除した値のコメントが残る場合の表示、局所書式、Undoの挙動を記録する。値の深いマージへ変わらないことを確認する。 |
| T22/T23/T24 故障 | 不正入力、未保存出力、未登録キー、権限不足、2件目の書込失敗、復旧失敗、適用中の外部編集を確認。事前検出は書込0回。途中失敗は残りを停止し、復旧済み/未復旧を区別。観測した同時編集は上書きしない。自動再試行を止め、明示reloadで再開する。 |
| T25 スコープ | folder/workspace/emptyの自動結果に加え、Globalと2つ目のfolderのバイト不変、`.code-workspace`のfolders/launch保持を確認。 |
| T26 元拡張 | 正式な元拡張を隔離extensionsだけに用意し、ID・版を記録。有効/未起動の状態はtabaqac書込0回。workspaceで無効化して再読込後の検出範囲と復帰、後から有効化した時の停止を確認。模擬API試験を実物の結果として扱わない。 |
| T27/T28 編集支援 | 対象3名のjsonc、補完、型診断、末尾カンマをオンライン/オフラインで確認。任意名のextendsと旧`$schema`を確認し、既存ファイルや利用者の関連付けを無断変更しない。直接Language Service検証の合格とは分ける。 |
| T30 失敗検出 | 故障注入のマーカー・Mocha失敗・終了コードを1.90.0と今回の安定版の両方で確認。 |
| T31/T33 正式ID・VSIX | P1未確認のため保留。開発用IDの試験は権限確認ではない。P1と受入が整ってから配布依存固定、VSIX内容、配布物だけの隔離起動を別途確認。 |


## 6. 保存と引き継ぎ

期待値、観測値、原因ログと各試験の版を管理記録に対応付ける。既存ファイルは同じディレクトリの未使用バックアップ名へ改名し、新版を元名で作成して読み戻す。ローカル保存とDropboxサービス側の照合は区別する。

推奨環境は隔離Windowsの実画面を操作できる端末と標準以上の推論設定。

> 隔離WindowsでT27の6行と回線遮断の証拠を取得したら、STAGE4_ACCEPTANCE.mdとSTAGE4_TEST_RESULTS.mdに従って判定してください。T01の可変URLと既存期待の差、T18の同じ親への再質問、T19の字下げは記録済みの結果で採否を確認してください。必要になった修正は対象条件に絞って再検証し、第4段階の可否と根拠を管理文書に記録してください。

根拠資料は [VS Codeの拡張試験手順](https://code.visualstudio.com/api/working-with-extensions/testing-extension) と [公式テストランナー](https://github.com/microsoft/vscode-test/blob/main/lib/runTest.ts)。
