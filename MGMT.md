# tabaqac 開発管理記録

更新日 2026-12-02（Asia/Tokyo）。開発方式はIDAD。

## v0.1.2　指定した設定のオブジェクトマージ（2026-12-02）

- `op78` では 2 つの参照が読み込まれていた。両方に `highlight.regexes` があり、旧版はオブジェクトを値単位で置き換えるため、共通1件が作品固有15件で置き換わった。ルール名の重複は0件。原本と出力を読み取りで照合した。
- ユーザーの採用判断に従い、同じ階層の `extends` と直接の `settings` の間で指定キーのオブジェクト直下項目を結合する `mergeObjects` を追加した。項目名が競合すると後の参照、次に直接指定が優先する。個別の項目は値ごと置き換える。配列・スカラー・null が指定されれば値を置き換える。指定キーは空白を含まない通常の設定キー。省略と空配列は同じ動作で、重複したキー指定は1件として扱う。
- `mergeObjects` の指定範囲は宣言した設定ファイルとその参照先。親子の優先順位、`root`、言語別ブロックのマージとその他の設定の置換は従来どおり。出力への適用は従来の書き込み経路を使用する。実装は `src/config.ts`、`src/config-loader.ts`、`schema.json`。単体と実ホストの回帰試験、README、CHANGELOG、manifest と lock を更新した。
- 修正前に1件＋15件の回帰試験で共通ルールの欠落を確認。修正後の単体・模擬APIは162件合格。隔離 Windows の VS Code 1.90.0 と 1.148.0 は各 folder 21件、workspace 18件、empty 1件で計80件合格。単体と両版の意図的な失敗が外側の終了コード1に伝播した。 [安定版一覧](https://update.code.visualstudio.com/api/releases/stable)
- [tabaqac-0.1.2.vsix](tabaqac-0.1.2.vsix) は55,712バイト、SHA-256 `29035B513612EB3A347FCCDFBB59037B0F2AF6E1F0E4FA3056718E9BC96F8BCE`。アーカイブ27件、刷新済みアイコン、実行時依存 `jsonc-parser` 3.3.1を照合。バックアップ・試験・管理記録・開発依存は配布対象外。
- 両版でこの VSIX を隔離プロファイルへ導入し、Highlight 2.1.0 の隔離コピーを読み込ませた。op78 の設定・ルールのコピーで指定前15件、指定後16件と両ソースのルール値を照合。再適用後のバイト一致、コメント、無関係な設定、`folders`、op78 原本4件の前後ハッシュ一致を確認した。 [証拠と保存記録](test-results/v0.1.2-2026-12-02/)
- 改名バックアップとローカル保存を照合済み。通常環境の導入と op78 への設定追加、Dropbox サービス側の同期照合、公開は今回未実施。通常環境で試す場合は v0.1.2 の導入後に `"mergeObjects": ["highlight.regexes"]` を op78 の `tabaqac.jsonc` 直下へ追加し、共通と作品固有の両方を確認する。

## v0.1.1　複数参照と出力書式（2026-12-02）

現行の `Dropbox/www/studio/tabaqac` を使用。着手時の `main` は `ebc5c82`。AGENTS.md、当記録、README、CHANGELOG、工程4の受入・結果、IDAD v1、共通外部記憶を照合した。既存のアイコン2点、`.gitignore`、利用者の `.vscode/tabaqa.json` と未追跡資料は作業開始時の差分を保全した。

### 要件・設計と実装

- 従来の文字列に加えて、空でない文字列の配列を受け付ける。上から取得し、同一階層では後勝ち、直接の `settings` を最優先とする。`[]` は参照なし。同じ参照を複数指定するとそれぞれの位置で適用する。親子優先順位、`root: true`、通常値の置換、言語別直下キーのマージを引き継ぐ。
- 旧版は `extends` が文字列1件で、JSONCパーサーが同じ名前の後の値を返していた。ラッパーの直下で2つ目の `extends` を構文木から検出し、ファイルと行・列および配列例を出す。他のキーの扱いは従来どおり。取得前に同じ階層のローカル参照を監視に登録し、途中の取得・解析・型検証エラーで一切適用しない。パス・HTTPS・出力への自己参照禁止を維持。型、schema、実エディタの診断を照合した。
- 報告元の実ファイルは未特定。旧版でオブジェクトや配列の要素を除く際に構文だけを捨て、字下げと改行を保持していた。コメント付きの値の型を変えるときにも同様の行が残った。LF と CRLF＋BOM、単一フォルダーと保存済みワークスペースの組合せで8件の失敗を先に再現した。キーを追加するときに直前の既存キーまでフォーマッタが整形する問題も4件再現した。修正は、今回の削除で空になった行だけを除き、コメントや既存の空行を保持する。追加は該当するコンテナーの末尾と必要な区切り文字だけを編集する。
- 既存ファイルのスカラーも JSONC 局所編集で適用する。VS Code の通常設定APIは出力がまだ存在しない場合に使う。実ホストで通常設定APIと、外部の再エンコード後に開いたままのエディタから保存する場合に BOM 消失を観測した。BOM 付き UTF-8 では、局所編集済みのバイトを同じディレクトリの一時ファイルに作り、未保存状態・対象の同一性・元のバイトを照合してから差し替える。再試行する場合も毎回照合する。BOM 付きの更新はエディタでは外部書き換えとして扱われる。BOM なしの保存は従来の編集・保存ガードを使用する。
- 実装は `src/config.ts`、`src/config-loader.ts`、`schema.json`、`src/jsonc-edit.ts`、`src/language-edit.ts`、`src/settings-merger.ts`。既存の適用計画、対応値の比較と順序、ロールバックは `src/settings-apply.ts` を引き継いだ。回帰試験は `src/test/unit/` と `src/test/suite/extension.test.ts`。README、CHANGELOG、manifest と lock を更新した。

### 検証と配布物

- Windows x64、Node.js 24.23.0、npm 11.21.3。単体・模擬APIは157件合格。故障注入は意図した1件の失敗と終了コード1を確認した。既存の5 fixture、優先順位、相対・絶対パス、混在参照、配列の型と重複キー、設定保持、値の縮小と切替、出力のバイト一致を検証した。
- 専用 VS Code 1.90.0 と 1.148.0 で各 folder 19件、workspace 16件、empty 1件、計72件合格。実ホストの故障注入は両版とも到達を記録し、意図したアサート1件と外側の終了コード1を照合した。1.148.0 は [Microsoft の安定版一覧](https://update.code.visualstudio.com/api/releases/stable) で確認した。
- `@vscode/vsce@3.6.2` で [tabaqac-0.1.1.vsix](tabaqac-0.1.1.vsix) を作成。54,865バイト、SHA-256 `BB26B46D10947B78B860321935B63CEFB11A0EB69B1767A9C54CF1EDF9F61CFC`。アーカイブ27件を照合し、実行時依存 `jsonc-parser` 3.3.1と刷新済み `logo.png` を確認。バックアップ・開発依存・試験・管理資料の混入なし。
- 同じ VSIX を新規プロファイルと専用拡張ディレクトリへ導入し、1.90.0 の folder と 1.148.0 の workspace でバージョン、拡張の実体、ローカルとHTTPSを混ぜた順序、重複とHTTP 404後の設定保持、配列縮小、コメント、CRLF、BOMと再適用後のバイト一致を確認した。TLSは隔離したローカルサーバーと専用証明書を使用し、1.90.0では試験先の接続に限って証明書を明示した。
- 改名前の原本とバックアップ、作成した元パスと準備版をSHA-256で照合。VSIXを正本のフォルダーへ保存し、読み戻した。既存差分はローカルの作業ツリーに保全。Dropbox同期先サービス側の照合は未実施。
- [検証記録、ファイル照合、ホストログ](test-results/v0.1.1-2026-12-02/)

### 残課題・再確認

- 通常利用環境での確認はユーザー実施。対象出力を保全してから、報告時の構成で複数の参照が効くことと、設定を切り替えても意図した空行・コメントが残ることを確認する。入力の `extends` が重複していれば1つの配列にまとめる。過去に生成された空行は既存の空行として扱う。
- 工程4の補足である実回線遮断・目視試験は今回未実施。ユーザーの作業中のファイルへは適用せず、ローカル VSIX の隔離確認までとした。Marketplace の publisher 権限は過去記録どおり未確認。GitHub・上流・Marketplace への送信は今回対象外。ローカル `origin/main` との比較で旧欠損オブジェクト `43ee3f6` が出る件は既存保留。作業ブランチのローカル差分で対象を照合した。

## 現在地

**第4段階は完了。** 2026-11-30のユーザー判断に従い、T27はスキーマ取得無効時の実エディタ試験とキットの静的照合で受入。実回線遮断試験は未実施の残課題として記録した。第5段階の文書整備としてREADMEとCHANGELOGを更新した。[最終判定](STAGE4_TEST_RESULTS.md)

| 要件 | 現在の判断 |
|---|---|
| T01 | 固定入力の互換性は合格。既存fixtureは5/5、固定コミットでの最深階層は両版52/52。可変mainの55キーは取得内容の変化で、旧期待との比較は4/5。未登録キーの適用拒否・出力保持を両版で再確認した。 |
| T18 | 修正後は両版で合格。同一依存では再読み込み中でもYes・No・閉じるの1回答で完了し、依存先が変わると再確認する。 |
| T19 | 修正後は両版で合格。追加キーと閉じ括弧を周囲の字下げに合わせ、5コメント・値・Undoを実エディタで確認した。 |
| T26 | 両版で合格。無効化とホスト再起動で適用が復帰し、再有効化と再起動で再び停止することを確認。 |
| T27 | 変更後の工程4条件で受入。VS Code 1.90.0／1.148.0の対象3名と、キット4,395ファイルの照合結果を採用。実回線遮断での確認は未実施。 |

単体・模擬API133件、VS Code 1.90.0と1.148.0の実ホスト54件が合格。単体の失敗伝播も確認した。未変更条件は対応する過去の証拠を使用する。publisher権限の確認、正式VSIX、通常環境へのインストール、公開は後工程。[要件別判定と試験の証拠](STAGE4_TEST_RESULTS.md)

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

## 第5段階　文書整備

READMEに利用者向けの編集支援、検証範囲、配布状況を反映し、CHANGELOGに親設定の確認と局所書式の修正を記載した。[README](README.md)・[CHANGELOG](CHANGELOG.md)

実回線遮断の追加確認は、隔離Windowsを利用できる時点で [手順](STAGE4_ACCEPTANCE.md) に沿って実施できる。正式publisher権限は未確認。ローカル導入用VSIXの検証結果は第6段階の記録を参照。

## 第6段階　ローカル導入準備（2026-11-30）

**第5段階は完了。第6段階のローカル導入準備は合格。** README・CHANGELOGを実装、manifest、第4段階の最終判定と照合した。第4段階の合格結果を引き継ぎ、既存試験の一律再実行は省略した。今回の変更はパッケージ設定と文書。

- 作成は Node.js 24.14.0・npm 11.9.0で `npm ci --legacy-peer-deps`、`npm run package`。`@vscode/vsce@3.6.2` を指定し、`vscode:prepublish` でコンパイルした。開発用ID `satsuki-thyme.tabaqac`、版 `0.1.0`、対応範囲 `^1.90.0` を使用。[VS Code公式のVSIX作成手順](https://code.visualstudio.com/api/working-with-extensions/publishing-extension#packaging-extensions)
- [tabaqac-0.1.0.vsix](tabaqac-0.1.0.vsix) は52,537バイト、27ファイル。SHA-256は `D5D11BB0522F3FC789ACCB228EE80777C1B16E634F987BBC911F7BD55637021B`。拡張本体11個のJavaScript、ルートのスキーマ、アイコン、README・CHANGELOG・MITライセンス、実行時依存 `jsonc-parser` 3.3.1のCommonJS実装とライセンスを確認した。ソース、型宣言、試験、管理記録、バックアップ、開発依存は除外。展開した依存の読み込みとJSONC解析も合格。
- Windows x64のVS Code 1.90.0と1.148.0で、それぞれ新規のユーザーデータ・拡張ディレクトリと使い捨てのワークスペースを作成。CLIでVSIXをインストールし、一覧に開発用IDの0.1.0だけが出ること、起動時に有効化することを確認した。JSONCのコメント・末尾カンマ、ローカル `extends`、直接指定の優先を確認し、出力の既存コメントと無関係な設定を保持した。インストール先の実行時ファイルとアーカイブの内容を照合した。[CLIの隔離オプション](https://code.visualstudio.com/docs/configure/command-line)・[保存検証と結果](SAVE_VERIFICATION_STAGE6_2026-11-30.json)
- 残課題はT27の実回線遮断下の確認、通常利用環境での導入、正式publisher権限の確認とMarketplace公開判断。通常環境へのインストールと公開はユーザー指示待ち。実回線遮断の確認は第4段階の完了条件から外した既決事項。
- 着手時の正本は `main` の `14793dd`。ローカルの `origin/main` は `2a773d8`。履歴参照時にオブジェクト `43ee3f6` を読めず、両ブランチの祖先関係は未確認。既存の `.gitignore` 差分と未追跡の第4段階保存記録3件は作業範囲外。既存の `.vscodeignore` の第4段階資料の除外3行は配布用設定の一部として採用した。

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


## 2026-11-30 通常利用環境へのローカル導入

- Windows x64 の通常版 VS Code 1.148.0 の既定プロファイルに `satsuki-thyme.tabaqac@0.1.0` を VSIX から導入した。52,537 バイトの `tabaqac-0.1.0.vsix` の SHA-256 は `D5D11BB0522F3FC789ACCB228EE80777C1B16E634F987BBC911F7BD55637021B` で、第6段階の保存検証記録と一致した。
- 稼働中の拡張ビューで `KalimahApps.tabaqa@0.0.12` の `Disable` を選択した。導入後の CLI 一覧で新旧両方のインストールを確認した。無効化時に既存ウィンドウには `Restart Extensions` が表示された。
- 同じ通常プロファイルの使い捨てフォルダで、ホストログに新版の起動を確認した。コメント・末尾カンマ付きの JSONC から `editor.tabSize: 7` が適用され、出力の既存コメントと `editor.wordWrap: "on"` が保持された。検証フォルダへの一時的な信頼は解除した。
- 導入前にユーザーの settings.json・keybindings.json、tabaqac.code-workspace、リポジトリの .vscode/settings.json・.vscode/tabaqa.json の5件をコピー保全した。検証後も全5件の SHA-256 が導入前と一致した。保全先は Windows の一時フォルダ内の `tabaqac-install-9eb0fa8d-696a-42be-8a8f-8b8123ade646` で、元パスとの対応は manifest.json に記録した。
- 実用確認は、普段のワークスペースで未保存の変更を保存し、`Developer: Reload Window` を実行する。拡張ビューで旧版が無効、新版が有効であることを確認し、`tabaqac: Reload Settings` を実行する。入力は既存の tabaqa.json のままでよい。出力先の .code-workspace または .vscode/settings.json で期待する継承値・上書き値と既存コメントを確認する。普段のワークスペースでの再起動後の適用結果はユーザー確認待ち。
- GitHub 反映と Marketplace 公開は今回の対象外。
