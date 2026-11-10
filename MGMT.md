# tabaqac 開発管理記録

更新日：2026-11-11（Asia/Tokyo）。方式：IDAD。

## 現在地

工程3Aの中核実装と自動試験を実施。工程3Bの正式publisher/配布設定の確定と工程4の実VS Code受入は未完了。通常環境へ導入できると判定した状態ではない。

対象：Dropbox `/www/studio/tabaqac`。GitHubの `satsuki-thyme/tabaqac` へは反映していない。起点は `main` / `bbc25d0a0316f1976414fdf87e51a036954bc36c`。コミット・push・PR・Marketplace操作・通常環境へのインストールは実施しない。

## 確定事項と前提

- D1採用：各 `.vscode` で `tabaqac.jsonc > tabaqac.json > tabaqa.json` の1つを選ぶ。選択ファイルが不正でも下位へフォールバックしない。
- D2採用：`KalimahApps.tabaqa` が同じ拡張ホストで検出されたらtabaqacの書き込みを止める。相手を自動無効化しない。
- P1：publisher候補はユーザー指定の `satsuki-thyme`。利用権限は未確認。manifestの開発用ID `satsuki-thyme.tabaqac` を設定したが、正式IDの利用可能性・公開権限を確認したとは扱わない。
- JSONC構文は3つの読込経路で共通。通常JSON、行/ブロックコメント、末尾カンマを許容。JSON5、空入力、型違いは拒否。
- 既存の階層・root・extendsと直接設定の優先順位・言語内キーのマージを維持する。参照先は生の設定オブジェクト。
- 入力の全取得・解析・型検証が成功する前に出力を変更しない。入力エラーで最後の成功結果を消さない。
- 出力はWorkspace対象。先頭workspaceを探索し、削除された入力キーを出力から自動削除しない。
- 上流MIT LICENSE全文と著作権をバイト単位で維持する。

設計書：[工程2 要件・設計 2026-11-10](https://chatgpt.com/library?file_id=libfile_b03d904a9d1881918217b5c5533aaa72&account_id=personal)。設計書のD1/D2未確定という作成時の状態は、上のユーザー採用回答で更新された。プロジェクト指示書、hope、IDADと共通索引を参照した。指定の `/ai/ChatGPT/etc/sources.md` を取得できなかったため `/ai/etc/sources.md` を代用した。

## 実装

| 領域 | 内容 |
|---|---|
| `src/config.ts` | jsonc-parser 3.3.1のparseTree/getNodeValue。エラーが0件のときだけ値を使う。型・BOM・位置・特殊キー・URL表示の秘匿 |
| `src/config-loader.ts` | 3名の選択、親探索、root、相対/絶対extends、出力自己参照拒否、依存先の追跡 |
| `src/https-loader.ts` | 15秒の全体期限、HTTPS redirect最大5回、status/abort/error、Buffer結合後のUTF-8復号 |
| `src/settings-apply.ts` | 事前検査、全件await、Workspace値の比較、逆順復旧、同時変更・未保存編集を上書きしない、失敗後の自動再試行停止 |
| `src/language-edit.ts` | 言語ブロック内の必要なキーだけJSONC編集。無関係なコメントを保持。dirty/version/text検査、apply/save結果の確認 |
| `src/reload-queue.ts` / `watch-plan.ts` | 再読込の集約・直列化、旧世代の適用禁止、対象を限定した非再帰監視。未存在・削除・再作成の検出 |
| `src/settings-merger.ts` / `extension.ts` | 一度だけの起動、親のみの場合の確認、競合検出、reload command、監視更新・dispose、出力と通知 |
| manifest/schema | 開発用名称、フォークURL、3名のjsonc関連付け、同梱schema、production parser依存 |
| テスト | assert失敗の伝播、5既存fixture、固定URLデータ、純粋処理・模擬ホスト、隔離実ホストrunner |
| 保全/配布設定 | backupをcompile/test/通常のGit追加/配布予定から除外。自動公開job除去。packageはP1/受入まで保留 |

技術上の補足：既存言語ブロックを `WorkspaceConfiguration.update('[言語]', object)` だけで置換すると内部コメントを失うため、既存ブロックは局所的な `WorkspaceEdit` とawaitしたsaveへ変更した。通常キーは設定APIを維持する。出力全体をJSON.stringifyで作り直していない。未保存/観測した同時変更は自動保存せず、未復旧として報告する。ただし複数キー更新や外部編集を完全に不可分にする保証はない。通常のobject値を丸ごと置換する場合の内部コメント、実VS Codeの保存イベントは受入で別途確認する。

## 実施した検証

環境：Linux、Node.js 24.22.1、npm 11.9.0、既存lockのTypeScript 5.4.5 / VS Code型1.90.0。実行時jsonc-parser 3.3.1を固定。既存のlocked依存は一括更新していない。

| 検証 | 結果 |
|---|---|
| `npm ci --ignore-scripts --no-audit --no-fund` | 成功。既存eslint関連のpeer/deprecation警告あり。脆弱性監査をしたという意味ではない |
| `npm test` | compile成功、83件合格。実VS Codeを動かさない単体/模擬API試験 |
| 既存5階層fixture | 5件とも既存期待値に一致。期待値ファイルは未変更 |
| `npm run test:failure-signal` | 意図的不一致がMochaの1 failure・プロセスexit 1へ伝播することを確認 |
| manifest/lock | name/version/engine整合。既存依存のlock項目不変。parserのみproduction追加 |
| バックアップ除外 | tsc --listFilesOnlyにbackupなし。test探索も対象外。配布物内部の確認は未実施 |
| LICENSE | 起点とバイト同一 |
| `npm run test:integration` | VS Code 1.90.0取得までは成功。画面サーバーなしでexit 1。テスト本体は未実行 |
| 隔離画面サーバーの試行 | 作業場所に展開したXvfbでもソケット作成を許されず起動不可。OS/通常環境への導入はしていない |

URL試験用 `src/test/fixtures/remote-settings.json` は [kalimahapps/configsの固定commit](https://github.com/kalimahapps/configs/blob/3e8cc0b61707efd10cf926329bc480cdb58a910d/.vscode/settings.json) から取得。blob `e08d9a4447530e8fc86d8438b1e353531c280fe0`。可変mainも確認したが試験には使用していない。

検証ログは `STAGE3_TEST_RESULTS.md`。保存後の原本・更新版・バックアップ照合は `SAVE_VERIFICATION_STAGE3_2026-11-11.json` で確認する。

## 受入に残る項目

83件の合格を工程2のT01〜T34すべての合格へ読み替えない。

| 設計上の範囲 | 今回 | 残り |
|---|---|---|
| T01〜T14、T17、T21〜T23、T29 | パーサー/loader/transport/queue/applyの自動試験 | 実ホスト、Windows絶対パス・大小文字、実ネットワーク経路 |
| T15〜T18、T24、T26 | 模擬APIでイベント、確認、競合、dirty、復旧を試験 | 実際のwatcher、元拡張の有効/無効、API可視範囲、権限・外部変更 |
| T19〜T20、T25 | 言語ブロックの局所編集・コメントと値・保存ガードの自動試験 | 実settings/code-workspace、通常object値内コメント、複数folder、Global不変、Undo/編集中の動作 |
| T27〜T28 | manifest/schema実装 | jsonc言語、補完、診断、末尾カンマ、旧$schema、オフライン確認 |
| T30 | 単体側の意図的失敗検出 | 実ホストrunnerでの失敗伝播 |
| T31〜T34 | 開発用manifest/起動試験コード、依存と文書・LICENSE・公開job除去 | 正式publisher権限、1.90.0/現行安定版、正式IDの受入、vsce固定とVSIX内部/隔離起動 |

## 次工程

1. 工程4：隔離したWindows/Desktop VS Code 1.90.0と現行安定版で読み込み〜設定適用〜編集支援を確認し、問題があれば実装修正。publisher権限を必要としない開発ホスト検証は先に進められる。
2. P1/工程3B：認証済みMarketplace管理画面で `satsuki-thyme` の正確なpublisher IDと利用権限を確認。GitHub名だけで利用可とはしない。登録・権限変更・公開は別の明示指示がある場合に行う。
3. P1および受入が整った後：vsceの採用版を確認・dev依存へ固定し、package保留を解除。VSIX内容と隔離起動を確認。通常環境への導入、GitHub反映、公開は引き続き別指示。
4. 工程5/6：README/検証記録を実受入結果に合わせ、未完了を解消して最終判定。

推奨：利用可能な高性能モデルのWorkモード。工程4はGUIの動く隔離テスト環境が必要。

実行用プロンプト：

> tabaqacのMGMT.md、工程2設計書、工程3の保存検証記録と最新ソースを確認し、工程4の検証・必要な修正を進めてください。隔離したVS CodeでJSONC、ファイル優先順位、継承、監視、元拡張との競合、コメント保持（言語ブロックと通常object値の内部を含む）、未保存編集・同時変更、失敗時保全、補完と診断を確認してください。1.90.0と現行安定版を区別して報告し、未実行を合格扱いにしないでください。publisher権限は未確認として、それに依存しない検証を進めてください。GitHubへの反映、通常環境へのインストール、公開は行わないでください。既存ファイルを更新するときは改名バックアップと独立読戻しを行ってください。

## 保存と復旧

既存ファイルは、検証済み更新版を用意した後で同じディレクトリの `.backup-2026-11-11-NN` 名に改名して保全し、元の名前で新規作成する。バックアップを削除しない。原本・変更一覧・保存先・読戻しハッシュは保存検証JSONに記録する。

復旧する場合は、更新版を別名で保全して元のパスが空であることを確認してから該当backupを元名へ戻す。既存パスを上書きしない。新規追加ファイルを除去する場合は別途範囲確認を行う。

## 主な技術根拠

- [Microsoft jsonc-parser](https://github.com/microsoft/node-jsonc-parser)、採用実ファイル3.3.1のUMD実装・型定義
- [VS CodeのJSON編集](https://code.visualstudio.com/docs/languages/json)
- [VS Code Configuration API](https://code.visualstudio.com/api/references/vscode-api#WorkspaceConfiguration)
- [VS Code 1.90.0 configurationEditing.ts](https://github.com/microsoft/vscode/blob/1.90.0/src/vs/workbench/services/configuration/common/configurationEditing.ts)
- [VS Code 1.90.0 extHostConfiguration.ts](https://github.com/microsoft/vscode/blob/1.90.0/src/vs/workbench/api/common/extHostConfiguration.ts)
