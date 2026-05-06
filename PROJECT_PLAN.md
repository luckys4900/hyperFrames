# 🎥 AI 動画量産システム開発計画
## 🎯 プロジェクト概要
Remotion と HyperFrames（または同等のロジック）を使用し、データ（JSON/CSV）に基づいて MP4 動画を自動生成するバッチ処理システムを構築する。
目的は「テンプレート 1 つに対して、データを差し替えて数十〜数百本の動画を自動書き出しする仕組み」の実装。
## 🛠 技術スタック
- **Core**: Node.js, TypeScript
- **Video Engine**: Remotion (React ベースの動画生成ライブラリ)
- **Template**: React, Tailwind CSS (または CSS Modules)
- **Data Source**: JSON / CSV / Google Sheets（Service Account）
- **Build Tool**: Vite (Remotion 推奨)
## 📂 ディレクトリ構成
video-generator/
├── src/
│   ├── components/       # 動画テンプレート用 React コンポーネント
│   │   ├── VideoTemplate.tsx
│   │   ├── TitleCard.tsx
│   │   ├── ProductInfo.tsx
│   │   └── SubtitleTelop.tsx
│   ├── compositions/     # Remotion の Composition 定義
│   │   ├── MainComposition.tsx
│   │   ├── calculateProductMetadata.ts
│   │   └── productVideoSpecs.ts
│   ├── templates/        # A/B レイアウト（Template A=シンプル / B=ポップ）
│   │   ├── templateIds.ts
│   │   ├── productMotion.ts
│   │   ├── TemplateA.tsx
│   │   └── TemplateB.tsx
│   ├── data/             # 入力データ (JSON/CSV) / YouTube要約の Product[] 出力
│   │   ├── products.json
│   │   └── summarized/
│   ├── scripts/          # バッチレンダリング / TTS 用スクリプト
│   │   ├── batch-render.ts
│   │   ├── generate-speech.ts
│   │   ├── generate-captions.ts
│   │   ├── download-and-transcribe.ts
│   │   ├── summarize-transcript.ts
│   │   └── lib/
│   │       ├── openai-social-metadata.ts
│   │       └── load-products-from-sheet.ts
│   └── index.ts          # Remotion エントリポイント
├── public/               # 静的アセット (画像、フォント等)
├── package.json
├── remotion.config.ts
└── tsconfig.json
## 🚀 開発ステップ
### Phase 1: 環境構築と Remotion 初期化
- [x] Node.js プロジェクトの初期化
- [x] `@remotion/cli`, `react`, `react-dom`, `typescript` のインストール
- [x] Remotion の初期テンプレート作成 (`npx create-video`)
- [ ] 開発用プレビューサーバー (`npx remotion studio`) の動作確認
### Phase 2: 動画テンプレートの設計 (React)
- [x] `VideoTemplate.tsx` の作成
  - 縦型 (1080x1920) または横型 (1920x1080) のコンポジション定義
- [x] 動的コンポーネントの実装
  - タイトル、説明文、画像、価格などを Props で受け取る設計
- [x] アニメーションの追加 (`useCurrentFrame`, `interpolate` を使用)
- [x] Tailwind CSS の導入とスタイリング
### Phase 3: データ連携と動的レンダリング
- [x] `products.json` の作成（サンプルデータ 3 件）
- [x] Remotion の `inputProps` を使用して外部データを受け取る実装
- [ ] プレビュー画面上でデータ切り替えが反映されるか確認
### Phase 4: バッチレンダリングスクリプトの実装
- [x] `scripts/batch-render.ts` の作成
- [x] JSON/CSV からデータを読み込み、ループ処理で `npx remotion render` を実行するロジック
- [x] 出力ファイル名の自動生成 (`output_{id}.mp4`)
- [x] エラーハンドリングと進捗表示の実装
### Phase 5: TikTok / Reels 向け TTS（ナレーション）
- [x] OpenAI TTS で商品テキストから `public/audio-cache/{id}.mp3` を生成する `generate-speech.ts`
- [x] Remotion `<Audio>` でナレーションを埋め込み（`Sequence` でフック後に再生）
- [x] `calculateMetadata` + `@remotion/media-utils` で音声長に応じた `durationInFrames`、説明・価格の表示タイミングを調整
- [x] `batch-render.ts` を「TTS → レンダリング」の順に更新（`--skip-tts`／`--skip-tts=false`、`--skip-captions` で制御）
### Phase 6: 自動字幕（タイムコード・テロップ）
- [x] OpenAI Whisper（`verbose_json` + `timestamp_granularities`）で mp3 から `CaptionCue[]` を生成（単語優先、無ければセグメント単位）
- [x] `SubtitleTelop.tsx` でナレーション開始フレームからの相対秒でハイライト & スケール
- [x] `public/audio-cache/{id}.captions.json` をキャッシュし、バッチが `captionCues` を props に注入
- [x] `generate-captions.ts` 単体検証用 CLI（`npm run captions`）
### Phase 7 複数テンプレート（A/B）

- [x] `src/templates/` に Template A（シンプル）／Template B（ポップ）
- [x] `products.json`（CSV 同様）の任意フィールド `templateId`（`a`|`b`、`simple`|`pop` でも可）。未指定時は両テンプレで出力
- [x] バッチがテンプレ分ループし、`output/output_{id}_{templateId}.mp4` と `props-temp/{id}_{templateId}.json`
### Phase 8 投稿メタデータ（SNS）

- [x] OpenAI Chat Completions で投稿文 3 案 + ハッシュタグを生成
- [x] `remotion still` で先頭フレーム PNG（`output/thumbnails/{id}_{templateId}.png`）
- [x] `output/metadata_{id}.json` に動画パス・サムネ・文案を集約（`--skip-metadata` でスキップ）
- [x] render / still の npx にリトライ
### Phase 9 運用（Google Sheets）

- [x] `google-spreadsheet` + `google-auth-library`（Service Account JSON）
- [x] `load-products-from-sheet.ts` でタブ行を `Product` に変換（1 行目ヘッダーは CSV と同じ列名: `id`, `title`, `description`, `price`, `imageUrl`, 任意 `ttsText`, `templateId`）
- [x] `batch-render.ts` に `--sheet-id` / `--sheet-name`（`--sheet-tab` 可）/ `--sheet-if-changed`（Drive `modifiedTime` を `output/.sheet-drive-sync.json` と比較して未更新ならスキップ）
### Phase 10 並列レンダリング（高速化）

- [x] `p-limit` で Remotion `render` / `still` を同時実行（全商品の props 準備後に一括キュー、`--concurrency` 既定 2、上限 64）
- [x] 並列時は `runNpxWithRetry` の試行をやや増やす（負荷下のリトライ）
- [x] `[レンダー 進捗] x/y 本完了` / `[サムネ 進捗]` で全体・商品単位の進捗を表示
### Phase 11 補助（YouTube 書き起こし）

- [x] `download-and-transcribe.ts` — `yt-dlp` で `tmp/audio/{videoId}.mp3`、Whisper `verbose_json`（segment）で `tmp/transcripts/{videoId}.json`（`npm run transcribe -- --url …`）
- [x] `summarize-transcript.ts` — 書き起こしを Chat で `{ title, ttsText, description }` に要約し、**Product[]** として `src/data/summarized/{videoId}.json` へ（`npm run summarize -- --video-id …` → `npm run batch -- src/data/summarized/{videoId}.json`）

## 💡 Cursor への指示プロンプト例

各フェーズ開始時に、以下のプロンプトを Cursor に貼り付けてください。
**Phase 1 開始時:**
> "Phase 1 に従って、Remotion プロジェクトの環境を構築して。TypeScript ベースで、`npx create-video` の構成を再現して。"
**Phase 2 開始時:**
> "Phase 2 に従って、商品紹介用の動画テンプレートを作成して。React コンポーネントで構成し、Tailwind CSS でスタイリングして。タイトル、画像、価格を表示し、フェードインのアニメーションをつけて。"
**Phase 3 開始時:**
> "Phase 3 に従って、外部 JSON データを Remotion の inputProps で受け取り、テンプレートに反映させる実装をして。"
**Phase 4 開始時:**
> "Phase 4 に従って、JSON 内の全データに対して自動でレンダリングを実行するバッチスクリプトを作成して。Node.js の `child_process` を使用して remotion cli を呼び出して。"
---
💡 使い方のヒント
1.  ファイル保存: 上記の内容を PROJECT_PLAN.md として保存してください。
2.  Cursor での読み込み: Cursor を開き、Cmd+I (Mac) / Ctrl+I (Windows) で Composer を起動、または Chat で @PROJECT_PLAN.md を参照させます。
3.  段階的進行: 一度に全部やろうとするとエラーが出やすいため、Phase 1 → 動作確認 → Phase 2 の順に進めるのが確実です。
このプランで進めれば、動画量産システムの骨格が自動的に構築されます。
