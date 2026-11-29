# tabaqac 開発管理記録

更新日 2026-11-30（Asia/Tokyo）。開発方式はIDAD。

## 現在地

**第4段階は未完了。** T26のWorkspace単位の切替は両版で合格。T27は最低版の対象3名で補完表示を確認した。残る実機操作は、隔離Windowsだけを回線から切り離し、両版で3名の編集支援を確認すること。[手動操作と期待値](STAGE4_ACCEPTANCE.md)

| 要件 | 現在の判断 |
|---|---|
| T01 | 固定入力は5/5、固定コミットでの最深階層も両版52/52。外部mainは前日と同じ55キーで旧期待に対し4/5。追加3キーの登録状況を両版で実測済み。 |
| T18 | 両版で親確認中に同じ入力を再読み込みすると最初の回答後に再質問が出る。同一依存への1回答では完了しない。依存切替後は古い承認で書き込まず、拒否・閉じる後は出力を保持する。 |
| T19 | 両版の保存結果を実画面で確認。入れ子の閉じ括弧2個が行頭に戻る。字下げの採否は保留。 |
| T26 | 両版で合格。無効化とホスト再起動で適用が復帰し、再有効化と再起動で再び停止することを確認。 |
| T27 | 1.90.0は3名とも候補リストに `extends` を表示。両版の回線遮断中の実画面は未確認。 |

実装 `86af82f` の検証と記録更新を行った。既存の単体126件・通常統合56件の合格は引き継いだ。各条件の期待値・前後の値・画面と失敗した観測の扱いは検証記録に集約した。publisher権限と正式VSIXは後工程。[今回の判定と証拠](STAGE4_TEST_RESULTS.md)・[ローカルの保存照合](SAVE_VERIFICATION_STAGE4_2026-11-30.json)

## 2026-11-29時点の記録

2026-11-29、現行の tabaqac に旧作業フォルダの Windows 修正を取り込んだ。工程4は継続。単体126件と、隔離した VS Code 1.90.0／1.148.0 の通常統合56件が合格した。意図したアサート失敗も両版で1件ずつ外側の終了コード1まで伝わった。実装と正本試験はローカルコミット 86af82f。

旧フォルダとの比較では、前回の現行54ファイル中49件が同一、5件に差があり、旧側にパス識別と回帰試験の2ファイルがあった。製品・ビルド・パーサーなど33件が旧検証時のハッシュと一致した。旧T04/T05/T09/T15/T16/T21等の証拠を引き継いだ。[引き継ぎの照合](test-results/stage4-resume-2026-11-29/carry-forward.json)・[正本の実行結果](test-results/stage4-resume-2026-11-29/summary.json)

実ホストで自己参照リンク、入れ子編集とUndo、HTTPS切断・タイムアウト、保存中の競合と復旧、旧スキーマと任意名の参照を検証した。既存5 fixtureは固定データで期待値に一致し、可変URLをそのまま使う最深階層では今回の取得内容が旧期待と食い違った。親設定の確認待ちに再読み込みしたとき、1.148.0で同じ質問の再表示を実証した。当日は1.90.0の回答ボタン操作が未確認だった。 [要件別の結果と残り](STAGE4_TEST_RESULTS.md)

保存はローカルの Dropbox 同期フォルダで読み戻し確認。通常環境への導入、正式VSIX、GitHub反映、公開は対象外。publisher権限は引き続き保留。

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

## 工程3の実装（工程4の修正は末尾）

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

## 工程3で実施した検証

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

## 工程3終了時の残り（工程4の最新状況は末尾）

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

**目的**　回線を切った隔離WindowsでT27の表示を判定し、T01の旧期待値との差、T18の再質問、T19の字下げを受入判定に反映する。元の入力と期待値は保全する。

**前提と完了条件**　試験用WindowsとT27キットを用意し、1.90.0と1.148.0の各3名について、回線遮断の根拠・言語・補完・型診断・末尾カンマの計6行がそろった時点で再判定する。残った仕様差は修正して対象条件を確認するか、利用者が採否を明示する。推奨は標準推論の作業モードと、隔離Windowsを操作できる環境。[操作手順](STAGE4_ACCEPTANCE.md)

> 隔離WindowsでT27の6行と回線遮断の証拠を取得したら、STAGE4_ACCEPTANCE.mdとSTAGE4_TEST_RESULTS.mdに従って判定してください。T01の可変URLと既存期待の差、T18の同じ親への再質問、T19の字下げは記録済みの結果で採否を確認してください。必要になった修正は対象条件に絞って再検証し、第4段階の可否と根拠を管理文書に記録してください。

## 保存と復旧

既存ファイルは、検証済み更新版を用意した後で同じディレクトリの `.backup-YYYY-MM-DD-NN` 名（作成日・未使用連番）に改名して保全し、元の名前で新規作成する。バックアップを削除しない。原本・変更一覧・保存先・読戻しハッシュは保存検証JSONに記録する。

復旧する場合は、更新版を別名で保全して元のパスが空であることを確認してから該当backupを元名へ戻す。既存パスを上書きしない。新規追加ファイルを除去する場合は別途範囲確認を行う。

## 主な技術根拠

- [Microsoft jsonc-parser](https://github.com/microsoft/node-jsonc-parser)、採用実ファイル3.3.1のUMD実装・型定義
- [VS CodeのJSON編集](https://code.visualstudio.com/docs/languages/json)
- [VS Code Configuration API](https://code.visualstudio.com/api/references/vscode-api#WorkspaceConfiguration)
- [VS Code 1.90.0 configurationEditing.ts](https://github.com/microsoft/vscode/blob/1.90.0/src/vs/workbench/services/configuration/common/configurationEditing.ts)
- [VS Code 1.90.0 extHostConfiguration.ts](https://github.com/microsoft/vscode/blob/1.90.0/src/vs/workbench/api/common/extHostConfiguration.ts)

## 工程4の検証・修正（2026-11-11）

現状照合：Dropboxの正規67ファイルと既存backup14ファイル、計81ファイルを取得または最新Content Hashで照合し、工程3保存記録の33更新版が一致した。`.git`の完全な作業ツリー状態は取得していない。指定索引は今回も取得できず、共通 `/ai/etc/sources.md` を代用。工程2・3記録、IDAD、要望、指示書を参照した。

修正：

1. `src/jsonc-edit.ts` を追加し、通常object/arrayと入れ子の言語設定のコメントを保持する局所編集を実装。値の置換・言語ブロックのキー単位マージという意味は変更しない。削除した値内のコメントは付近に残る場合がある。特殊キー、重複キー、BOM/CRLFも試験。
2. `language-edit.ts` / `settings-apply.ts` / `settings-merger.ts` で、書込直前の期待値、開いた文書とディスク、非同期検査中の版・本文変化を検査。観測した同時変更を保存しない。既存のscalarと出力新規作成はWorkspaceConfiguration APIを維持。複数キー/外部ファイル書込を不可分にする保証はない。
3. `https-loader.ts` で、404やredirect応答の本文を読み捨てる際にもerror/abortedを受け止める。修正前に未処理errorによるexit 1を再現し、回帰試験を追加。
4. 実ホストrunnerをfolder/workspace/emptyへ拡張し、失敗時の隔離profile/workspace/logsを保全。故障注入の到達マーカーとhost-results.jsonを追加。テスト未起動のexit 1をassert故障検出合格とみなさない。
5. README/CHANGELOG、配布除外を実態へ整合。manifest/lock/schema/tsconfig/LICENSE/workflowは今回変更しない。

検証：

- 更新前83件、更新後114件の単体/模擬API試験が合格。既存5fixtureの期待値は未変更。
- 意図的な不一致はMocha失敗・exit 1に伝播。実ホスト側の故障注入は未実行。
- JSON Language Service 5.3.11 / 6.0.0-next.4を作業用に分離し、各18件の直接schema検証が合格。VS Codeの言語関連付け・実際の設定schema・GUI診断の合格ではない。製品依存には追加していない。
- Microsoft配布サービスから1.90.0と当時のstable=1.145.3を取得。両方が画面初期化で停止し試験本体未実行。Windowsも未実行。
- 実HTTPSの固定GitHub URLは、このNode実行環境で取得失敗。成功する外部URL経路とWindows固有挙動は受入待ち。
- compile成功、バックアップのTypeScript探索除外、LICENSEと依存固定を確認。VSIX内部検証は未実施。

保存と独立読戻しは `SAVE_VERIFICATION_STAGE4_2026-11-11.json` を証拠とする。全体判定は **工程4継続・実機確認待ち**。publisher権限確認、GitHub反映、通常環境へのインストール、公開は行っていない。

## 2026-11-12の再開確認

判定：**工程4未完了・隔離Windows実行環境待ち**。今回のWindows統合試験、実ホスト故障注入、GUI手動確認は未実施。拡張の不合格を検出したという意味ではない。

| 確認項目 | 今回の結果 |
|---|---|
| 指定4文書 | MGMT.md、STAGE4_TEST_RESULTS.md、STAGE4_ACCEPTANCE.md、SAVE_VERIFICATION_STAGE4_2026-11-11.jsonを取得。取得バイトのサイズ・Dropbox Content Hashを照合 |
| 前回の保存状態 | 保存検証JSONの更新・新規17ファイルは、現在のDropboxのサイズ・Content Hashとすべて一致。全git作業ツリーを検査したわけではない |
| コマンド実行環境 | Linux x86_64。DISPLAYなし。Unixソケット生成はPermissionError / errno 1。これは環境の確認で、VS Code試験の失敗伝播結果ではない |
| 操作可能なデスクトップ | computerTarget=linux。接続済みWindowsデスクトップなし。利用可能な連携からWindows実行手段も確認できなかった |
| 今回の統合試験 | 1.90.0・実行時安定版とも未実施。今回、現行安定版の実行番号も未確認。1.145.3は前回取得時の記録 |
| 今回の証拠 | 新しいhost-started.json / host-results.json / 故障到達マーカー / 試験出力前後はない。代替のファイルを合格証拠として生成しない |
| 前回の試験証拠 | 単体・模擬API114件、単体の失敗伝播、直接Language Service各18件の既存記録を保持。今回の再実行結果ではない |
| 今回の変更 | 管理記録・判定表・受入手順のみ。製品コード・テストコード・依存は変更しない。根拠のない製品修正は行わない |
| 保存 | 今回の3文書は原本を同一ディレクトリで改名して更新。新しい保存証拠はSAVE_VERIFICATION_STAGE4_2026-11-12.json。前回の2026-11-11.jsonは履歴として維持 |

指定索引 `/ai/ChatGPT/etc/sources.md` はNOT_FOUNDであり、共通 `/ai/etc/sources.md` を代用した。IDAD、要望、プロジェクト指示書、工程2設計の試験層と照合した。publisher権限は未確認。GitHub反映、通常環境へのインストール、公開は行っていない。

再開には、Windowsでコマンドを実行し、隔離VS Codeの画面を操作できる実際の環境が必要。同じ環境でモデルやチャットを切り替えるだけで、この前提が満たされるとは扱わない。
