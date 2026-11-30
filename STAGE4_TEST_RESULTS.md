# tabaqac 工程4 検証・修正記録

## 2026-11-30　工程4の最終判定

**工程4完了。** 2026-11-30のユーザー判断により、T27の受入にはスキーマ取得無効時の実エディタ試験とキットの静的照合を採用する。実回線遮断時の試験は未実施の残課題とし、工程4の完了条件から外した。

| 対象 | 最終照合 |
|---|---|
| T27 | VS Code 1.90.0と1.148.0で対象3名の計6ケースが合格。jsonc、extends補完、rootのboolean型診断、末尾カンマを確認した。各版の独立したHTTP対照はスキーマ取得無効時0要求、有効化後2要求。旧リモートスキーマの警告を期待した別ケースの失敗は履歴に保持。キット4,395ファイルのSHA-256とサイズの照合を採用する。 [実エディタとHTTP対照](test-results/stage4-resume-2026-11-29/editor-schema/)・[キット照合](test-results/stage4-followup-2026-11-30/offline-verify.log) |
| 修正後の回帰 | 正本54ファイルのSHA-256が試験入力と一致。単体・模擬API133件合格、単体故障注入は1失敗・exit 1。両版のfolder各15件／workspace各12件で計54件合格・exit 0。T18のYes・No・閉じるは両版計6件、T19は両版の保存後テキストとUndoを照合。 [追試の証拠](test-results/stage4-followup-2026-11-30/) |
| その他 | T01の固定入力5/5と固定コミット両版52/52を採用。可変mainの旧期待との差と未登録キーの適用拒否は記録済み。T26の無効化／再有効化とホスト再起動は両版の既存合格を採用。T28の旧スキーマと利用者の関連付け、空ウィンドウと実ホスト故障伝播などの未変更条件は、下記の既存要件別結果を採用。 |
| 残課題・保留 | T27の実回線遮断下の6件は未実施。T31・T33・T34に関わる正式publisher権限確認・正式VSIX・配布、および通常環境への導入は保留。 |

この最終判定では保存済みの試験結果と入力を照合した。合格済み試験の再実行は省略した。

## 2026-11-30　T27のキット再照合と実施可否（受入条件変更前）

今回のセッションで準備済みキットの SHA-256 とサイズを 4,395 ファイルすべて再照合した。両方の Code.exe の製品バージョンは 1.90.0 と 1.148.0。拡張の package.json と schema.json は正本とハッシュが一致し、対象3名の jsonc 登録と同梱スキーマへの相対参照を確認した。3つの fixture にはコメントと末尾カンマがあり、スキーマでは root が boolean、extends が文字列。今回のセッションでは Ethernet が Up で、このセッションとは別に回線を切れる Windows ゲストを確認できなかった。静的照合の保証範囲はキットの整合性とローカル参照の設定まで。ゲストでの起動、回線遮断、補完表示、型診断の出現と解消、末尾カンマの許容は回線遮断下で未実施。スキーマ取得無効時の既存の実エディタ試験と HTTP 対照を補助証拠として維持し、合格済み試験の再実行は省略した。

**判定はT27未実施、工程4未完了。** T18・T19の修正後回帰は以下の既存合格を採用する。

## 2026-11-30 追試の判定（受入条件変更前）

**第4段階は未完了。T27の回線遮断時の実画面は未実施。** Windows x64の隔離コピーで、Node.js 24.14.0・npm 11.9.0を使用。試験コピーと正本のソース・定義54ファイルのSHA-256が一致した。専用VS Codeは最低版1.90.0と実行時安定版1.148.0。単体・模擬APIは133件合格。単体の意図的な失敗は1件・終了コード1。実ホストは各版folder 15件とworkspace 12件、計54件合格。[追試の入力・ログ・出力](test-results/stage4-followup-2026-11-30/)・[Microsoftの安定版一覧](https://update.code.visualstudio.com/api/releases/stable)

| 要件 | 判定と根拠 |
|---|---|
| T01 | **互換性は合格。** 固定fixtureは5/5、最深階層の固定コミットは両版52/52。可変mainの旧期待との差（55キー、旧期待で4/5）は取得内容の変化として既存証拠を採用。未登録キーがある場合の適用拒否・出力保持は今回の両版folder/workspaceでも合格。期待値とfixtureは維持した。 |
| T18 | **合格。** 両版で同一依存の確認待ちに再読み込みし、Yes・No・閉じるの各1回答後に再質問が0件。Yesでは24から18へ適用、No・閉じるでは24と出力ハッシュを保持。参照先BからCへ変更すると、BへのYesの後も18を保持し、Cへの新しいYesで22を適用。Windows UI Automationによる6実行はすべて終了コード0。[通知と出力の照合](test-results/stage4-followup-2026-11-30/t18-summary.json) |
| T19 | **合格。** 同じ実エディタ試験で、新規キー2件は6空白、閉じ波括弧2件は4空白。既存5コメントが各1回残り、配列・言語別値・無関係な値が期待どおり。Undo後は旧内容のバッファがdirtyになり、ディスクは保存済みの内容を維持した。初回folderの各1件は行内コメントを許さない試験アサーションで失敗した。アサーションを修正して再実行し、両版とも終了コード0。単体では2空白・4空白・タブとCRLFも確認した。 |
| T27 | **回線遮断時は未実施。** この端末でネットワークを個別に遮断できるWindowsゲストを確認できなかった。修正後の転送キット4,395件を用意し、別読込の `-VerifyOnly` で全件照合。接続時の両版のスキーマ試験は合格。先行のダウンロード無効時の試験も引き継ぎ、回線遮断の観測は [受入手順](STAGE4_ACCEPTANCE.md) に従って取得する。 |

空ウィンドウの起動、実ホストでの意図的失敗、T26の切替など、今回の修正対象外の条件には既存の合格証拠を採用した。通常環境へのインストール、正式VSIX作成、公開は保留。


## 2026-11-30　残っていた5件の受入判定

**工程4は継続。** 下表は追試前の判定。11月29日以前の件数も各実行時点の記録として保持する。

| 要件 | 判定 | 期待値と観測結果 |
|---|---|---|
| T01 既存5階層 | 固定入力は合格。可変 `main` と旧期待値の比較は4/5 | 11月30日02:35 JSTに同じURLから取得した2,859バイトは前日の応答とSHA-256が一致。最深階層は従来52キー、可変参照で55キー。未登録キーの事前検出により実出力は空のまま。固定コミットでは52/52。今回は追加3キーの登録状況だけを両実ホストで測定し、既存fixture・期待値は維持した。 |
| T18 親確認 | 実画面の確認は完了。同じ依存への回答が1回で済む期待には未達 | 両版で回答待ちに同じ入力を再読み込みすると、初回回答後も24のままで同文が1件再表示された。2回目のYesで18、No／×では24を維持。同じ親ファイルの参照先をBからCへ切り替えたとき、古いYesの後は18、新しいYesで22。 |
| T19 出力の書式 | 画面確認済み。字下げの採否は保留 | 両版とも通常objectはコメントを含む1行の形を保持した。言語別ブロックでは、親キーが4空白なのに内側のキーが2空白、内側の閉じ波括弧2個が行頭になる。通常配列・入れ子の値、5コメント、Undoのバッファとディスクは前回の観測どおり。 |
| T26 元拡張との共存 | 両版で合格 | 同じ隔離プロファイルで元拡張0.0.12の「Disable (Workspace)」と「Restart Extensions」を実行するとAPIから不可視になり、出力14→27。「Enable (Workspace)」で再び検出し、入力を31に変えて明示reloadしても27。次のホスト再起動後も27で、SHA-256と更新時刻が一致。 |
| T27 編集支援 | 1.90.0の候補リストを確認。両版の回線遮断時の画面は未確認 | 最低版で対象3名すべてに `JSON with Comments`、候補 `$schema` と `extends`、文字列を指定した `root` の下線を目視。各対象文書の診断は3行目のboolean型違反1件だけで、末尾カンマの診断は0件。今回は回線を接続したままの表示試験。 |

### 追加で確かめた内容と証拠

- **T01**　前回の75証拠ファイルを照合した。旧期待の設定は、言語別キーを展開した52出現・固有48設定すべてが両版で登録済みだった。今回実測した追加キーのうち、`github.copilot.advanced` と `fileNestingUpdater.autoUpdate` は両版で未登録。`workbench.experimental.modernUI` は1.148.0だけで登録済み。削除キーは0、既存の `eslint.validate` には `yml` と `yaml` が加わった。固定コミットでの互換結果、可変URLと旧期待の不一致、未登録設定の書込拒否を個別に判定した。[取得内容と旧実行の照合](test-results/stage4-2026-11-30/t01/source-audit.json)・[最低版の登録](test-results/stage4-2026-11-30/t01/1.90.0-registry.json)・[安定版の登録](test-results/stage4-2026-11-30/t01/1.148.0-registry.json)
- **T18**　今回の最低版Yesと両版のNo・×の計5実行は終了コード0。実ボタンをWindows UI Automationで操作した。2回目のNo・×の後、同じ依存をさらに再読み込みしても回答可能な行は0件、設定ファイルは全時点でバイト一致。前回の安定版Yesも含め、初回の回答を廃棄して同文が順に出る現象を確認した。旧受入記録の「同じ依存へのYesは1回で適用」と差がある。依存切替時の古い回答による適用防止と拒否時の出力保持は合格。[今回の5実行](test-results/stage4-2026-11-30/t18/verification.json)・[前回の安定版Yes](test-results/stage4-resume-2026-11-29/t18/verification.json)・[従来の期待値](test-results/stage4-resume-2026-11-29/inherited/T18_EVIDENCE_REVIEW_2026-11-18.json)
- **T19**　前回の実ホストが保存した編集前・保存後の本文をそのまま開き、両版の実ウィンドウを撮影した。`/*removed column*/` は削除した要素があった配列の末尾、`/*actions*/` は新しい値の後に残った。書式の差を画面上で確認し、全体整形や保存・Undo試験の再実行は行っていない。[最低版の編集前](test-results/stage4-2026-11-30/editor/1.90.0-m5geym/T19-before.png)・[最低版の保存後](test-results/stage4-2026-11-30/editor/1.90.0-m5geym/T19-saved.png)・[安定版の保存後](test-results/stage4-2026-11-30/editor/1.148.0-4OAweT/T19-saved.png)
- **T26**　1.90.0のホストPIDは35604→42884→24008、1.148.0は29220→45532→3960。拡張の実画面で操作し、各版の同一プロファイルでAPI可視性、isActive、実際の出力とログを照合。不可視時のisActiveは未取得。再有効化の直後とホスト再起動後のどちらでも、入力31を明示reloadした際の出力は27だった。[画面操作・ホスト・出力の照合](test-results/stage4-2026-11-30/t26/verification.json)
- **T27**　1.90.0の補完はウィジェットを開いてスクリーンショットを照合した。11月29日の両版のスキーマ取得無効試験とHTTP対照は引き継ぐ。この端末では、外部接続を個別に切れるWindowsゲストを確認できなかった。回線遮断時の画面確認に使う転送用キットを準備し、ファイルを読み戻した。[隔離起動と転送の手順](STAGE4_ACCEPTANCE.md)・[キットの照合](test-results/stage4-2026-11-30/offline/kit-verification.json)[tabaqac.jsonc](test-results/stage4-2026-11-30/editor/1.90.0-m5geym/T27-tabaqac.jsonc.png)・[tabaqac.json](test-results/stage4-2026-11-30/editor/1.90.0-m5geym/T27-tabaqac.json.png)・[tabaqa.json](test-results/stage4-2026-11-30/editor/1.90.0-m5geym/T27-tabaqa.json.png)

11月30日にMicrosoft配布一覧の先頭が1.148.0であることを確認した。Windowsの専用VS Code 1.90.0／1.148.0、専用プロファイル・拡張領域・試験フォルダを使用。実装は `86af82f`、着手時の管理記録は `43ee3f6`。3正本は前回保存時のSHA-256に一致した。画面試験の開発コピーは、正本の57ファイルと以前の製品・生成物等33ファイルを照合。撮影補助が起動しなかった初回は画像0件、専用子プロセスで再実行した2版は終了コード0、画像は合計9枚。単体126件、通常統合56件、意図的失敗2実行は前回の証拠を使用した。[画面の照合と実行別の記録](test-results/stage4-2026-11-30/editor/visual-review.json)・[受入手順](STAGE4_ACCEPTANCE.md)・[ローカル保存検証](SAVE_VERIFICATION_STAGE4_2026-11-30.json)

## 2026-11-29 再開後の判定（履歴）

**正本のWindowsパス重複と試験補助を修正。単体126件、通常統合56件が合格した。工程4の実機受入は継続する。** 製品・試験のローカルコミットは 86af82f。

### 引き継ぎと実行範囲

旧 tabaqac-stage4 の11月12〜18日の記録と、現行 tabaqac の11月29日初回記録を照合した。初回の54ファイルと旧側の対応ファイルのうち49件は同じ。差があったのは config-loader、settings-merger、watch-plan、run-test、extension.test の5件で、path-identity と回帰試験 path-trace.test は旧側にだけ存在した。製品4ファイルと単体1ファイルを旧検証版と同じバイトで取り込んだ。試験2ファイルは旧版の修正に今回の起動環境初期化・証拠採取と追加ケースを合わせた。前回の817証拠ファイルをハッシュ照合し、旧側からレビュー、ホスト結果、journal等43ファイルを読み戻して保全した。 [比較一覧](test-results/stage4-resume-2026-11-29/carry-forward.json)・[T16原記録](test-results/stage4-resume-2026-11-29/inherited/T16_EVIDENCE_REVIEW_2026-11-17.json)・[T04/T05/T09/T21原記録](test-results/stage4-resume-2026-11-29/inherited/FOCUSED_EVIDENCE_REVIEW_2026-11-18.json)

Windows x64、Node 24.21.0、npm 11.19.0。安全に分離した一時コピーでlockに従い514パッケージをオフライン導入し、正本と試験コピーの57ファイルを照合した。旧検証時の製品ソース・生成JS・依存など33件が今回のビルドとSHA-256一致。安定版は当日のMicrosoft配布一覧の1.148.0。各起動に専用workspace・profile・extensionsを使った。 [入力一覧](test-results/stage4-resume-2026-11-29/integration-source.json)・[Microsoftの安定版一覧](https://update.code.visualstudio.com/api/releases/stable)

| 実行 | VS Code 1.90.0 | VS Code 1.148.0 |
|---|---:|---:|
| 単一フォルダ | 15/15、exit 0 | 15/15、exit 0 |
| 保存済み複数フォルダ | 12/12、exit 0 | 12/12、exit 0 |
| 空ウィンドウ | 1/1、exit 0 | 1/1、exit 0 |
| 意図的失敗 | 1件到達、exit 1 | 1件到達、exit 1 |

単体は前回の113合格・1失敗から126合格・0失敗。重複を生じた親子継承の期待7件と既存fixture期待値は維持した。通常統合は正本ハーネスの変更後に必要な6実行を実施した。個別試験名、版、シナリオ、pending 0、外側終了コードを照合した。故障注入は通常合格数から除外した。 [単体ログ](test-results/stage4-resume-2026-11-29/unit.log)・[実行サマリー](test-results/stage4-resume-2026-11-29/summary.json)

### 2026-11-29時点のT01〜T34判定

| 要件 | 観測結果 | 判定・残り |
|---|---|---|
| T01 | 固定データなら5/5。第三者拡張4種類が設定を登録した両版で、元の4階層は一致。最深階層の生の main は元期待52キーに対し55キー。未登録キーを検出して空出力を保持。隔離コピーの参照だけを既知コミットに固定すると52/52一致 | 可変URLのまま旧期待に対する合格は4/5。差の扱いを記録 |
| T02・T13・T17・T22 | 両版で実HTTPS。1.90.0に残っていたJSONC適用、途中切断、15秒タイムアウト、遅延取得後に最新33を保持する条件を追加。切断・期限超過で出力バイト不変 | 今回の制御サーバーと既存の固定URL・redirect・404の範囲を確認 |
| T03・T06・T10・T12・T29 | 単体で文字列とUTF-8、型と省略、優先順位・値置換、言語内キー、参照先、特殊キーを確認 | 単体対象完了 |
| T04・T05・T07・T08・T09・T11・T21 | 旧版の追加96条件（両版各48、T04/05/09/21）と現行の回帰を照合。Windowsで同一監視対象7件。候補順位、root、既存出力保持は合格 | 既確認条件の再試験は不要 |
| T14 | 両版の単一フォルダで、出力ディレクトリを指すjunctionの実体を照合。自己参照を含む入力で直接値37は適用されず、出力バイト不変 | リンク別名の追加条件完了 |
| T15・T16 | 親 .vscode の消失・再作成は旧GUIで確認。旧T16の4実行で監視先切替、実watcher解放、再作成など28判定。今回、製品・ビルドのハッシュと原記録を照合 | 合意済みの監視条件完了 |
| T18 | 安定版で親Aの質問中に同じ入力でreloadし、最初のYes後は24で同文を再表示、2回目のYesで18。参照先Bへの質問中にCへ切替えると、古いYesでは18、新しいYesで22。1.90.0は親選択と24まで確認 | 同じ依存での逐次再質問を再現。最低版で回答の時系列、安定版で回答待ちのNo・閉じるなどが未確認 |
| T19・T20 | 通常配列、言語内の配列・入れ子オブジェクトを実エディタで更新。削除要素近傍を含む5コメントと無関係な値が残った。Undoは旧バッファに戻りdirty、ディスクは保存済みの新しい内容を保持。両版で一致 | 自動観測完了。局所書式の見た目は手動受入で確認 |
| T23・T24 | 両版で2件目の保存参加処理に競合を発生させ、3件目の停止、逆順復旧、復旧できないキーの区別、外部編集保持、自動再試行停止、明示reloadで復帰を確認。読み取り専用の実ファイルは両版で拒否 | 試験対象の保存イベント・read-only属性は完了。Windows ACL全般は測定外 |
| T25 | 54件の前後でGlobalと第2フォルダを照合。複数フォルダ24件の前後で folders と launch が一致。空ウィンドウ両版で合格 | 完了 |
| T26 | 実元拡張0.0.12の7ファイルを照合。未起動の3時点でisActive=false、製品起動と明示reload後も出力値14・バイト・mtimeが一致し、設定イベント0。両版exit 0。有効・起動時無効化・再有効の既存結果も引き継ぎ | 稼働中のWorkspace単位の無効化・再有効化とホスト再起動の実画面確認が残る |
| T27 | 両版でスキーマ取得無効時に対象3名のjsonc、extends補完、型診断、末尾カンマを確認。HTTP対照は無効時0要求、有効化後2要求 | 1.90.0の候補リスト目視と回線を切った実画面は未確認 |
| T28 | 両版で旧スキーマURLを明示すると旧正規表現の診断が現れ、拡張は.jsonc参照を適用して27。任意名の.json/.jsoncおよび利用者指定plaintextの関連付けと原文を保持 | 対象の実エディタ条件完了 |
| T30・T32 | 最低版と実行時安定版の実ホストに到達、正本の通常6実行が合格。両版で故障到達マーカー・1 failure・exit 1を照合。単体の失敗伝播は同一ソースでの前回合格を引き継ぎ | 正本スイートのWindows対応完了 |
| T31・T33・T34 | 開発用IDでの起動は確認済み。publisher権限・正式IDは未確認 | 正式VSIXと配布は保留 |

### 補足試験の根拠

- T01では可変mainに3キー追加、eslint.validateの変更、未登録の github.copilot.advanced を確認した。最低版のESLint言語クライアントには版要件の警告が出た。4拡張の設定登録と固定データでの実出力は確認できた。既存の入力・期待値は維持した。 [全fixtureと固定コミット対照](test-results/stage4-resume-2026-11-29/t01-fixtures/summary.json)
- 1.90.0のHTTPS試験では特定の127.0.0.1ポート宛ての試験GETだけに一時証明書を与えた。証明書とホスト名の検証は有効。通常の信頼設定では同じ証明書を拒否。9接続の指紋と、15,095msのタイムアウトを照合した。 [HTTPS記録](test-results/stage4-resume-2026-11-29/https-1.90.0/verification.json)
- 保存競合は実ホストの保存参加イベントとディスク編集で再現した。2件を逆順復旧できた場合、1件だけ復旧できた場合、外部編集を守って復旧を見送った場合の診断と保存値を照合した。 [1.90.0の出力](test-results/stage4-resume-2026-11-29/fault-1.90.0-NPLSyB/merger.log)・[安定版の出力](test-results/stage4-resume-2026-11-29/fault-1.148.0-texV1q/merger.log)・[読み取り専用の対照](test-results/stage4-resume-2026-11-29/permission-1.90.0-4c2Lsj/results.json)
- 旧スキーマの試験で、ダウンロード無効時に予想した警告が現れず、初回の補足プロセスは両版exit 1。ローカルHTTPサーバーで要求数を直接測る対照は両版exit 0。旧URL有効時の型・パターン診断、同梱スキーマの補完と実際の適用値を個別に判定した。 [1.90.0の条件別結果](test-results/stage4-resume-2026-11-29/editor-schema/1.90.0-report.json)・[安定版の条件別結果](test-results/stage4-resume-2026-11-29/editor-schema/1.148.0-report.json)・[外部取得の対照](test-results/stage4-resume-2026-11-29/editor-schema/download-control/1.148.0-report.json)
- T18は安定版で質問・回答と出力を12時点で保存。1.90.0はボタンを一意に識別できず外側exit 1。T26は両版で実物が未起動の条件に到達した。稼働中の切替は1.148.0で操作項目を取得したがWorkspace単位の無効化を実行できず、個別試験はexit 1。1.90.0も画面操作が未確認。 [T18の照合](test-results/stage4-resume-2026-11-29/t18/verification.json)・[1.90.0の元拡張](test-results/stage4-resume-2026-11-29/t26-early/1.90.0-early.json)・[安定版の元拡張](test-results/stage4-resume-2026-11-29/t26-early/1.148.0-early.json)・[安定版の切替操作](test-results/stage4-resume-2026-11-29/t26-early/workspace-ui/local-script/switch.json)

今回の保存範囲はローカル。新規の保存・照合記録は [SAVE_VERIFICATION_STAGE4_RESUME_2026-11-29.json](SAVE_VERIFICATION_STAGE4_RESUME_2026-11-29.json)。通常環境への導入・正式VSIX作成・公開は保留。

## 2026-11-29 初回Windows実行（正本修正前の履歴）

**工程4は継続。Windows実ホストの主要試験は両版で確認できた。** Windows NT 10.0.26300.0 x64、Node.js 24.21.0、npm 11.19.0。ローカルの作業ツリーから製品・試験・依存定義など54ファイルを一時フォルダへ複製し、実行前後で原本とコピーのSHA-256を照合した。ワークスペース、ユーザーデータ、拡張ディレクトリを試験専用に用意した。

| 試験 | VS Code 1.90.0 | VS Code 1.148.0（実行時のMicrosoft安定版） |
|---|---|---|
| 単一フォルダ | 12件合格、exit 0 | 12件合格、exit 0 |
| 保存済み複数フォルダ | 12件合格、exit 0 | 12件合格、exit 0 |
| 空ウィンドウ | 1件合格、exit 0 | 1件合格、exit 0 |
| 意図的アサート失敗 | 1件失敗、exit 1、到達マーカーと指定メッセージを確認 | 1件失敗、exit 1、到達マーカーと指定メッセージを確認 |

通常6組はそれぞれ host-started.json の版・Windows・シナリオ・故障注入フラグ、host-results.json の試験名・件数・合否・保留0件、外側の終了コードを照合した。表の単一フォルダ・複数フォルダは下記の試験補助を使った再実行。空ウィンドウと故障注入は現行suite。 [結果と終了コード](test-results/stage4-2026-11-29/summary.json)

- コンパイルと依存導入は成功。現行の `npm test` は113件合格、1件失敗。親子継承テストでは値が一致し、同じWindowsファイルの元表記と小文字の正規表記が監視対象に入り、文字列の集合が期待7件に対して8件になった。大文字小文字を区別しない照合では7件。単体の `test:failure-signal` は合格。 [単体ログ](test-results/stage4-2026-11-29/unit.log)・[パスの照合結果](test-results/stage4-2026-11-29/unit-trace.json)
- 初回はシェルから継承した `ELECTRON_RUN_AS_NODE=1` でElectronがNodeとして動き、6組が試験起動前に終了した。試験プロセスから継承変数を除いて再実行すると両版でWindowsホストに到達した。現行suiteのfolder/workspaceはセットアップで `c:\` と `C:\` を厳密比較して止まった。隔離コピーでWindowsパス比較の補正と試験ごとの前後保存を加えた。製品コードや正本の試験ソースに編集は加えていない。 [初回ログ](test-results/stage4-2026-11-29/initial-launch/matrix.json)・[現行suite](test-results/stage4-2026-11-29/original-suite/matrix.json)・[試験補助での結果](test-results/stage4-2026-11-29/windows-adjusted-suite/matrix.json)
- 安定版folderでは試験本体12件の後にGlobalのバイト比較が失敗。変化は `extensions.autoUpdate` の `false` から `"off"` だけだった。tabaqacなしの対照で同じ変化を再現し、安定版用の初期値を `"off"` にした新規プロファイルで12件とGlobal比較が通った。 [変更前後の対照](test-results/stage4-2026-11-29/checks-final/stable-control/control-results.json)・[安定版folderの最終結果](test-results/stage4-2026-11-29/checks-final/stable-adjusted-folder/host-results.json)
- Windowsパスを使う親子継承、出力を指す別表記の拒否、固定URLの取得・リダイレクト・404時の出力不変、通常オブジェクトのコメント保持とUndoを両版で確認。Undo後の編集バッファとディスク上の保存済み内容も採取した。安定版ではローカルHTTPSで途中切断、ヘッダー待ちタイムアウト、遅い取得の後の連続更新も合格。1.90.0ではローカル試験証明書を使う接続が失敗し、この3ケースは未到達。外部固定URLの確認は1.90.0でも通った。 [補足実行結果](test-results/stage4-2026-11-29/summary.json)
- 実物の `KalimahApps.tabaqa` 0.0.12 を試験専用ディレクトリに導入した。有効・起動済みの状態で書き込みを停止し、起動時の `--disable-extension` 指定で適用が復帰し、無効化指定を外した起動で再び停止することを両版で確認。設定出力の前後を保存した。 [元拡張の試験](test-results/stage4-2026-11-29/extra-final/exit-codes.json)
- WindowsのアクセシビリティAPIで1.148.0の親確認通知のYes・Noと、画面上の補完候補 `extends` を確認。Yesで適用、Noで出力不変。通知を閉じる操作と1.90.0の画面要素は取得できず、自動化で確認できた分までを記録した。 [画面操作の記録](test-results/stage4-2026-11-29/summary.json)

### 初回実行時点の要件別判定（履歴）

| ID | 確認結果 | 残り |
|---|---|---|
| T01 | Windowsの単体試験で既存5 fixture合格。実ホストでは従来名を含む探索試験が合格 | 第三者の設定登録を含む既存5 fixtureの実ホスト比較 |
| T02 | 実ホストの選択ファイル・ローカルextends、安定版の制御可能なHTTPSでJSONC受入を確認 | 1.90.0のローカル試験CAを使う経路 |
| T03 | 文字列、UTF-8、構文を単体で確認 | なし |
| T04 | 不正入力時の出力バイト不変を両版で確認 | なし |
| T05 | 型の拒否を単体、実ホストの出力と診断を統合試験で確認 | なし |
| T06 | 項目省略、空設定、重複を単体で確認 | なし |
| T07 | 3候補の全7通りを両版で確認 | なし |
| T08 | 選択した上位候補が不正なときの出力不変を両版で確認 | なし |
| T09 | 親子の優先順位とrootを両版で確認。監視対象の生パス件数の単体アサートが失敗 | Windowsの監視対象の重複を整理して単体再実行 |
| T10 | 優先順位、値単位の置換、言語内キーのマージを単体で確認 | なし |
| T11 | Windowsのドライブ絶対パス、逆スラッシュ、大小文字差を両版で確認 | なし |
| T12 | extends先の生オブジェクトを単体で確認 | なし |
| T13 | 実ネットワークの固定URL、query、リダイレクト、404は両版。途中切断、タイムアウトは安定版で出力バイト不変 | 1.90.0で制御可能なローカルHTTPSの試験接続 |
| T14 | ドライブ・大小文字の別表記での出力自己参照拒否を両版で確認 | Windowsリンク別名での追加確認 |
| T15 | 候補の作成・変更・削除を両版で確認 | 親の `.vscode` ディレクトリの削除と再作成 |
| T16 | 外部extends作成・変更後の監視復旧を両版で確認 | 実ホストでの監視解除・依存切替後の再作成 |
| T17 | 取得中に入力を連続更新し、安定版で最新値を保持 | 1.90.0で制御可能なHTTPSの試験接続 |
| T18 | 安定版の通知でYes適用・Noで出力不変を確認 | 閉じる操作、1.90.0の通知操作、依存変更後の再確認 |
| T19 | コメント保持、object置換、Undoのバッファとディスクを実ホストで確認 | 配列・言語内の入れ子編集を実画面で確認 |
| T20 | 言語キーを保持しGlobal値をコピーしないことを両版で確認 | なし |
| T21 | 入力から消えた設定キーが残ることを両版で確認 | なし |
| T22 | 不正入力・不正参照で出力を保ち、参照先の作成で復旧することを確認 | なし |
| T23 | 不正・未登録・dirty入力の無変更を確認。途中失敗と逆順復旧は模擬APIの証拠あり | 実ホストでの途中書き込み・復旧失敗・外部同時編集 |
| T24 | 安定版で書き込み不可ファイルを拒否。未保存出力と未登録キーの保護は両版 | 権限・保存イベントの追加条件 |
| T25 | folder/workspace/empty、48件の前後でGlobalと2つ目のフォルダのバイト不変、24件の前後で `.code-workspace` の `folders` と `launch` の保持を照合。安定版のGlobal移行は独立した対照試験で確認 | なし |
| T26 | 元拡張0.0.12が有効・起動済みで停止、起動時無効化で復帰、再度有効で停止 | 稼働中の切替・未起動の元拡張を実物で確認 |
| T27 | 3名のJSONC、末尾カンマ、補完プロバイダー、型診断を両版で確認。安定版で画面に出た `extends` 候補をアクセシビリティAPIで確認 | 1.90.0の候補表示と両版のオフライン時の動作 |
| T28 | 旧スキーマと任意名について直接Language Serviceの先行証拠あり | 旧 `$schema` と任意名の参照先を実エディタで確認 |
| T29 | 特殊キーをデータ扱いすることを単体で確認 | なし |
| T30 | 実ホストの意図的な失敗とexit 1を両版で確認 | なし |
| T31 | 開発用IDで隔離起動を確認 | 正式publisherの権限 |
| T32 | VS Code 1.90.0と実行時安定版1.148.0で通常6組と故障注入2組を実行 | 正本の試験ハーネスに必要なWindows対応 |
| T33 | 配布対象の先行静的点検あり | 正式VSIXを作成し内部と隔離起動を確認 |
| T34 | LICENSE、manifest、文書の先行照合あり | 正式publisher IDの確定 |

試験結果は [証拠のSHA-256](test-results/stage4-2026-11-29/sha256.json) と対応する。証拠の出力前後は各試験のsetup終了時とteardown時。dirty試験の後半には試験用バッファの後片付けの保存が含まれる。意図的失敗の外側終了コードは通常試験の成功に加えていない。通常のVS Codeへの導入・GitHub反映・公開は行っていない。保存の確認範囲はローカル。Dropbox側の同期は未照合。

次工程ではWindowsの監視パス件数と試験ハーネスを整理し、残る実ホスト項目を同じ隔離条件で確認する。標準以上の推論設定と、操作可能なWindows環境を使う。引き継ぐ場合は「MGMT.mdと本節の証拠を読み、Windowsの監視対象パスの失敗と試験準備の問題を修正し、両版の正本スイートを再実行してから、要件別判定で残っている実ホスト項目を確認してください」。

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

## 2026-11-11に実施した検証（履歴）

| 検証 | 結果と範囲 |
|---|---|
| 着手時の正本照合 | Dropboxの正規67+既存backup14=81ファイルを最新Content Hash/取得バイトで照合。工程3の33更新版と一致。`.git`全体のstatusは未確認 |
| 環境 | Linux x86_64 / Node 24.22.1 / npm 11.9.0 / TypeScript 5.4.5。product依存jsonc-parser 3.3.1固定 |
| 更新前 | `npm test` 83件合格。既存fixtureの期待値を変更せず再現 |
| 更新後 | `npm test` compile成功、114件合格（単体・模擬API）。追加31件 |
| 単体の意図的失敗 | Mocha失敗とexit 1を確認。検出用コマンド自体は成功 |
| schema直接検証 | Microsoft JSON Language Service 5.3.11 / 6.0.0-next.4、各18ケース合格。製品の依存に追加していない |
| VS Code 1.90.0 | commit `89de5a8d4d6205e5b11647eb6a74844ca23d2573`。取得後の起動が画面初期化で停止。テスト本体未実行 |
| 現行安定版 | Microsoft配布サービスが1.145.3、commit `dcd3ad6e368fbe19d03f37054a40dbaf40d676f4` を返した。起動は同様に停止。テスト本体未実行 |
| Windows | 利用できる実行環境がなく未実施 |
| 外部HTTPS | 固定GitHub URLへのNode HTTPS取得がこの実行環境で失敗。成功経路は未確認。模擬通信の合格で代用しない |
| バックアップ除外等 | TypeScript探索にbackupなし。LICENSE、package/lock、schema、tsconfig、workflowは今回不変。VSIX未作成 |
| publisher/GitHub/導入/公開 | 権限未確認。GitHub反映、通常環境インストール、公開は実施しない |

schema試験はパッケージ単体を直接呼んだもの。設定schemaは最小限の試験用登録で、jsoncの検査オプションを与えた。VS Code自身の言語関連付け、実登録済み設定、GUI診断、オフラインでの拡張起動は未検証。1.145.3のmanifestは `^6.0.0-next.4` を宣言しているが、同梱された内部解決版そのものを再現したという意味ではない。

## 再現した問題と修正

1. **内部コメントの消失。** 通常objectの設定API型置換と、既存言語ブロック内の入れ子objectの編集で、値に含まれるコメントが消える。修正前の実関数による不一致をexit 1で再現。構文木とスキャナーで値・区切りを局所編集し、コメントを保持する `jsonc-edit.ts` を追加した。通常object/arrayは値として置換し、欠けた内部キーを残す深いマージへ変更していない。削除した値のコメントは付近に残る場合がある。
2. **非同期の出力確認。** 予定した変更前の値、開いた文書、ディスク本文、編集後の版を確認。文書を開く間やディスク確認中に観測した変更は上書き・保存しない。ファイルシステムとVS Code保存を完全に不可分にする保証はない。
3. **読捨て中のHTTPS応答エラー。** 404/redirectで本文を読み捨てる際のerrorが未処理となることを独立プロセスのexit 1で再現。status分岐前にerror/abortedハンドラを登録し、処理全体の失敗へ伝える。
4. **統合試験の証拠不足。** folder/workspace/emptyと意図的assert失敗を追加。失敗時のprofile/workspace/logsを保全し、host-started.jsonとhost-results.json、故障注入到達マーカーを設けた。起動失敗のexit 1をassert伝播成功とは扱わない。

通常scalarおよび出力の新規作成はWorkspaceConfiguration APIを維持した。既存のobject/array/言語ブロックのみ局所WorkspaceEditとawaitしたsaveを用いる。入力名の優先順位、root/extends、既存の設定マージ、元拡張との競合方針、publisherの扱いは変更していない。

## 2026-11-12時点のT01〜T34判定（履歴）

2026-11-12更新。前回証拠を維持し、今回の実行と分けて判定した。U=単体、I=実ホスト統合、M=手動、P=配布・構成確認。Uのみが対象のT03/T06/T10/T12/T29は既存の合格を維持し、今回の新規合格とは数えない。残る29項目は必要なI/M/Pに未実施・保留があり、全体合格にしない。模擬APIや直接Language ServiceはI/Mの代替ではない。

| ID | 判定（2026-11-12） | 前回までの証拠 | 残り |
|---|---|---|---|
| T01 | 未完了（実機未実施） | 単体：既存5fixture合格 | 実ホストの既存fixture受入 |
| T02 | 未完了（実機未実施） | 単体：3経路のJSONC合格 | 実ホスト |
| T03 | 合格（既存U証拠を維持） | 単体：文字列/UTF-8合格 | 当該U範囲は合格 |
| T04 | 未完了（実機未実施） | 単体：不正構文合格 | 実ホストの出力不変 |
| T05 | 未完了（実機未実施） | 単体：型検査合格 | 実ホスト |
| T06 | 合格（既存U証拠を維持） | 単体：省略/空設定/重複等合格 | 当該U範囲は合格 |
| T07 | 未完了（実機未実施） | 単体：7候補組合せ合格 | 実ホスト |
| T08 | 未完了（実機未実施） | 単体/模擬：フォールバック禁止合格 | 実ホストのバイト不変 |
| T09 | 未完了（実機未実施） | 単体：階層/root合格 | 実ホスト |
| T10 | 合格（既存U証拠を維持） | 単体：優先順位/浅い置換合格 | 当該U範囲は合格 |
| T11 | 未完了（実機未実施） | 単体：相対/絶対/jsonc合格 | Windowsパスと実ホスト |
| T12 | 合格（既存U証拠を維持） | 単体：生設定の扱い合格 | 当該U範囲は合格 |
| T13 | 未完了（実機未実施） | 模擬通信合格。応答errorの修正 | 成功する外部HTTPSを実行環境で未確認 |
| T14 | 未完了（実機未実施） | 単体：自己参照拒否合格 | Windows別表記/実ホスト |
| T15 | 未完了（実機未実施） | 模擬：作成/変更/削除合格 | 実watcher/Windows |
| T16 | 未完了（実機未実施） | 模擬：依存切替と復旧合格 | 実watcher解放 |
| T17 | 未完了（実機未実施） | 単体/模擬：直列化合格 | 実ホスト連続保存と遅延URL |
| T18 | 未完了（実機未実施） | 模擬：Yes/No/閉じる合格 | 実際の確認UI |
| T19 | 未完了（実機未実施） | 単体/模擬：object/array/入れ子コメント保持を追加 | 実保存/書式/Undo |
| T20 | 未完了（実機未実施） | 単体：言語内部キー保持、Global非コピー合格 | 実ホスト |
| T21 | 未完了（実機未実施） | 単体/模擬：キー非削除合格 | 実ホスト |
| T22 | 未完了（実機未実施） | 単体/模擬：故障時無変更・復旧監視合格 | 実ホスト |
| T23 | 未完了（実機未実施） | 単体/模擬：逆順復旧、同時編集検出合格 | 実ホストの途中失敗/復旧不能 |
| T24 | 未完了（実機未実施） | 単体/模擬：dirty/不正/未登録を拒否 | 実権限不足・保存イベント |
| T25 | 未完了（実機未実施） | 単体：workspace JSON局所編集を確認 | 実folder/workspace/emptyとGlobal不変 |
| T26 | 未完了（実機未実施） | 模擬：元拡張検出中は停止 | 実物の有効/無効/再有効化 |
| T27 | 未完了（実機未実施） | 直接Language Service：3名のschema、補完、型、末尾カンマ合格 | 実エディタの言語ID/登録/オフライン |
| T28 | 未完了（実機未実施） | 直接Language Service：旧schema/任意名の範囲を確認 | 実エディタ/利用者の関連付け |
| T29 | 合格（既存U証拠を維持） | 単体：特殊キーを保持 | 当該U範囲は合格 |
| T30 | 未完了（実機未実施） | 単体：意図的失敗のexit 1伝播を確認 | 実ホストの到達マーカー・失敗伝播 |
| T31 | 未完了（P1・受入保留） | 開発manifest/テスト準備 | 実ホスト起動と正式publisher権限 |
| T32 | 未完了（実機未実施） | compile/依存固定合格。両VS Code版を取得 | 両版での実ホスト受入 |
| T33 | 未完了（P1・受入保留） | 配布除外の静的点検 | P1/受入後のVSIX作成・内部・隔離起動 |
| T34 | 未完了（P1・受入保留） | manifest/README/著作権/workflowを照合 | 正式publisher IDの確定は保留 |

## 2026-11-12の検証と保存手順（履歴）

実行コマンド・前提・期待値・次回指示は `STAGE4_ACCEPTANCE.md`。推奨は利用可能な高性能モデルのWorkモードと、実際にGUIを動かせる隔離Windows/Desktop環境。P1未確認のためvsce/正式VSIXは保留。

今回の変更元は同じディレクトリの `.backup-2026-11-12-NN` へ改名し、元パスに更新版を新規保存する。元IDを維持したbackupと更新版をそれぞれ独立読戻しする。今回の結果・サイズ・SHA-256・Dropbox Content Hashは `SAVE_VERIFICATION_STAGE4_2026-11-12.json` に記録する。`SAVE_VERIFICATION_STAGE4_2026-11-11.json` は前回分を変更せず保持する。復旧時は更新版を別名で保全して元パスが空であることを確認し、該当backupを元名へ戻す。削除・上書きによる復旧はしない。

参照：工程2設計書 `libfile_b03d904a9d1881918217b5c5533aaa72`、工程3報告 `libfile_10b81e3324b0819188817cb23c27a9b2`、MGMT.md、STAGE3_TEST_RESULTS.md、工程3保存検証JSON。指定索引の取得に失敗したため共通 `/ai/etc/sources.md` を代用し、IDAD/hope/プロジェクト指示書も参照した。

技術根拠：

- [VS Code JSON編集](https://code.visualstudio.com/docs/languages/json)
- [VS Code拡張の統合試験](https://code.visualstudio.com/api/working-with-extensions/testing-extension)
- [公式CI手順のXvfb要件](https://code.visualstudio.com/api/working-with-extensions/continuous-integration)
- [VS Code 1.90.0 configurationEditing](https://github.com/microsoft/vscode/blob/1.90.0/src/vs/workbench/services/configuration/common/configurationEditing.ts) と [jsonEdit](https://github.com/microsoft/vscode/blob/1.90.0/src/vs/base/common/jsonEdit.ts)：object値をJSON.stringifyで置換する経路を確認。
- [jsonc-parser 3.3.1 README](https://github.com/microsoft/node-jsonc-parser/blob/v3.3.1/README.md) と取得済みnpm実装：parseTree/scanner/modify/applyEdits。

## 2026-11-11の実行ログ（今回は再実行していない）

### comment-regression-baseline.log

```text
{"[javascript]":{"editor.codeActionsOnSave":{
      "source.fixAll": "never"
    }}}
node:internal/assert/utils:77
    throw err;
    ^

AssertionError [ERR_ASSERTION]: nested object comment must survive
    at [stdin]:5:27
    at runScriptInThisContext (node:internal/vm:219:10)
    at node:internal/process/execution:451:12
    at [stdin]-wrapper:6:24
    at runScriptInContext (node:internal/process/execution:449:60)
    at evalFunction (node:internal/process/execution:283:30)
    at evalTypeScript (node:internal/process/execution:295:3)
    at node:internal/main/eval_stdin:51:5
    at Socket.<anonymous> (node:internal/process/execution:205:5)
    at Socket.emit (node:events:526:24) {
  generatedMessage: false,
  code: 'ERR_ASSERTION',
  actual: false,
  expected: true,
  operator: '==',
  diff: 'simple'
}

Node.js v24.22.1

```

### https-response-error-baseline.log

```text
node:events:505
    throw er; // Unhandled 'error' event
    ^

Error: body failure
    at [stdin]:3:205
    at process.processTicksAndRejections (node:internal/process/task_queues:85:11)
Emitted 'error' event at:
    at [stdin]:3:192
    at process.processTicksAndRejections (node:internal/process/task_queues:85:11)

Node.js v24.22.1

```

### unit-final.log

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
    ✔ create/change/delete events reselect names, and invalid selected input keeps bytes (434ms)
    ✔ creation of previously absent .vscode switches watchers (115ms)
    ✔ missing extends recovery is watched; unused watchers are disposed (118ms)
    ✔ original extension blocks writes even when not active and resumes after removal (115ms)
    ✔ dirty, invalid output and unregistered settings prevent all writes
    ✔ apply failure rolls back and stops automatic retry until explicit reload (172ms)
    ✔ deleting and recreating .vscode is detected by its parent watcher (216ms)
    ✔ ordinary object settings preserve nested comments and replace omitted keys through guarded edits
    ✔ a target changed while opening the document is not overwritten
    ✔ dispose closes all watchers

  HTTPS transport
    ✔ UTF-8 split across chunks is decoded only after concatenation
    ✔ follows relative HTTPS redirect
    ✔ rejects status
    ✔ rejects network
    ✔ rejects aborted
    ✔ rejects downgrade
    ✔ rejects loop
    ✔ drained 404 response errors are handled
    ✔ drained 302 response errors are handled
    ✔ total timeout also covers missing headers
    ✔ already aborted request never opens a connection

  Composite settings comments and replacement semantics
    ✔ updates nested values, removes omitted keys, adds keys without deep merging
    ✔ property deletions all, trailing=false
    ✔ property deletions all, trailing=true
    ✔ property deletions a, trailing=false
    ✔ property deletions a, trailing=true
    ✔ property deletions b, trailing=false
    ✔ property deletions b, trailing=true
    ✔ property deletions c, trailing=false
    ✔ property deletions c, trailing=true
    ✔ property deletions a,c, trailing=false
    ✔ property deletions a,c, trailing=true
    ✔ property deletions a,b,c, trailing=false
    ✔ property deletions a,b,c, trailing=true
    ✔ array element replacement and shrink retain comments without concatenating arrays
    ✔ array removal and growth cover empty through longer results
    ✔ array growth retains old comments
    ✔ type changes retain discarded subtree comments
    ✔ strings containing comment symbols remain literal values
    ✔ unchanged values preserve bytes including CRLF, tabs, and BOM
    ✔ workspace edits preserve folders, launch and sibling settings
    ✔ last duplicate key is edited; removing a key removes all duplicates
    ✔ special keys remain data without changing prototypes
    ✔ removing a setting retains its comments
    ✔ invalid output and invalid workspace settings are rejected before editing

  Observed disk changes during guarded edits
    ✔ stale open document prevents editing and saving
    ✔ a document edit during the asynchronous disk check is not saved
    ✔ disk change after the edit is left unsaved for review

  Language block comment preservation
    ✔ single and compound language blocks keep unrelated comments and values
    ✔ saved multi-folder workspace targets settings only and supports rollback
    ✔ dirty documents are never edited or saved
    ✔ an observed concurrent edit is left unsaved
    ✔ awaits edit and save, rejects refused edits and failed save


  114 passing (1s)


```

### failure-signal-final.log

```text
npm warn Unknown env config "http-proxy". This will stop working in the next major version of npm.

> tabaqac@0.1.0 test:failure-signal
> node ./dist/test/failure-signal.js

PASS: intentional mismatch produced one Mocha failure and process exit 1.

```

### schema-5.3.11-final.log

```text
{
  "status": "PASS",
  "cases": 18,
  "languageService": "5.3.11",
  "requests": [
    "vscode://schemas/settings/workspace",
    "test://legacy/schema"
  ],
  "scope": "Direct language-service validation, minimal settings schema stub, no VS Code host or language association test"
}

```

### schema-6.0.0-next.4-final.log

```text
{
  "status": "PASS",
  "cases": 18,
  "languageService": "6.0.0-next.4",
  "requests": [
    "vscode://schemas/settings/workspace",
    "test://legacy/schema"
  ],
  "scope": "Direct language-service validation, minimal settings schema stub, no VS Code host or language association test"
}

```

### integration-final-1.90.0.log

```text
Isolated test: folder; requested VS Code: 1.90.0; evidence: /tmp/tabaqac-integration-onUk2C
[17:1111/131635.710683:ERROR:bus.cc(407)] Failed to connect to the bus: Failed to open socket: Operation not permitted
[17:1111/131635.864336:ERROR:ozone_platform_x11.cc(244)] Missing X server or $DISPLAY
[17:1111/131635.864367:ERROR:env.cc(257)] The platform failed to initialize.  Exiting.
Exit code:   1
Test workspace, profile and logs retained: /tmp/tabaqac-integration-onUk2C
Failed

```

### integration-final-1.145.3.log

```text
Isolated test: folder; requested VS Code: 1.145.3; evidence: /tmp/tabaqac-integration-06JdWb
[17:1111/131636.502618:ERROR:dbus/bus.cc:406] Failed to connect to the bus: Failed to open socket: Operation not permitted
[17:1111/131636.675089:ERROR:ui/ozone/platform/x11/ozone_platform_x11.cc:257] Missing X server or $DISPLAY
[17:1111/131636.675119:ERROR:ui/aura/env.cc:246] The platform failed to initialize.  Exiting.
Exit code:   1
Test workspace, profile and logs retained: /tmp/tabaqac-integration-06JdWb
Failed

```

### https-live-proxy.log

```text
ConfigError: https://raw.githubusercontent.com/kalimahapps/configs/3e8cc0b61707efd10cf926329bc480cdb58a910d/.vscode/settings.json?[redacted]: HTTPS request failed
    at fail (/workspace/scratch/44f42be57f48/verify-03/dist/https-loader.js:51:41)
    at ClientRequest.<anonymous> (/workspace/scratch/44f42be57f48/verify-03/dist/https-loader.js:91:35)
    at ClientRequest.emit (node:events:526:24)
    at handleSocketAfterProxy (node:_http_agent:377:9)
    at node:_http_agent:447:9
    at node:_http_agent:491:14
    at node:internal/util:581:20
    at node:https:419:9
    at node:internal/util:581:20
    at Socket.onTimeout (node:https:401:7) {
  source: 'https://raw.githubusercontent.com/kalimahapps/configs/3e8cc0b61707efd10cf926329bc480cdb58a910d/.vscode/settings.json?stage4=1'
}

```
