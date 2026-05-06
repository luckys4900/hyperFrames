# AI 動画バッチ生成システム — 仕様書

**ファイルの場所:** リポジトリ直下の `SPEC.md`（`hyperFrames/SPEC.md`）です。Explorer や Cursor のファイルツリーで **`SPEC.md`** を選べば開けます。

対象コードは **`video-generator/`** 配下の Remotion パイプラインです。パス表記の「`src/`」「`output/`」は特に断りがなければ **`video-generator/` からの相対**です。

---

## 1. 概要

| 項目 | 内容 |
|------|------|
| 目的 | JSON / CSV / **Google スプレッドシート**の商品データから、縦型ショート向け動画を**一括生成**する |
| エンジン | Remotion 4.x、`npx remotion render` / `npx remotion still` をバッチから起動 |
| 主コンポジション ID | `ProductVideo` |
| TTS・字幕・投稿文案 | OpenAI API（環境変数で API Key などを指定） |

### 1.1 処理の流れ（バッチ全体）

1. **データ読込** — ローカルファイル or Google Sheet  
2. **準備（商品ごと・直列）** — TTS（mp3）→ Whisper 字幕（任意）→ テンプレごとの `props` JSON 作成  
3. **動画レンダー（並列）** — 全 `(商品 × テンプレ)` を `--concurrency` 本まで同時実行  
4. **メタデータ（商品ごと）** — Chat で投稿文・タグ → `still` でサムネ（並列）→ `metadata_{id}.json` 保存  

---

## 2. ディレクトリと成果物（`video-generator/` 基準）

| パス | 説明 |
|------|------|
| `src/data/products.json` | デフォルトのサンプル入力（JSON 配列） |
| `public/audio-cache/{id}.mp3` | TTS 出力（キャッシュ） |
| `public/audio-cache/{id}.captions.json` | Whisper 字幕キャッシュ |
| `output/output_{id}_{templateId}.mp4` | 書き出し動画（`templateId` は `a` or `b`） |
| `output/props-temp/{id}_{templateId}.json` | Remotion に渡した `props` のコピー |
| `output/thumbnails/{id}_{templateId}.png` | 先頭フレームの PNG |
| `output/metadata_{id}.json` | 投稿用メタ情報（下文・タグ・パス） |
| `output/.sheet-drive-sync.json` | `--sheet-if-changed` 用の Drive `modifiedTime` キャッシュ |

`output/` と `public/audio-cache/*.mp3` 等は `video-generator/.gitignore` 対象です。

---

## 3. 商品データ（Product）スキーマ

JSON / CSV / スプレッドシートの**列名は統一**します。

| フィールド | 必須 | 説明 |
|------------|------|------|
| `id` | ○ | ファイル名・キャッシュキーに使う一意 ID（英数字推奨） |
| `title` | ○ | 商品タイトル |
| `description` | ○ | 説明文（TTS 未指定時のナレーション元） |
| `price` | ○ | 表示用価格文字列（例: `¥9,800（税込）`） |
| `imageUrl` | ○ | 商品画像 URL |
| `ttsText` | 任意 | 指定時、TTS は `description` ではなくこちらを読む |
| `templateId` | 任意 | 未指定: **テンプレ a と b の両方**で出力。指定時: そのテンプレのみ |

### 3.1 `templateId` の許可値

内部では `a`（シンプル）/ `b`（ポップ）に正規化されます。

- `a`, `b`, `simple`, `pop`（大文字小文字は区別しない想定）

---

## 4. メタデータ JSON（`metadata_{productId}.json`）

投稿フローを止めずに再利用するための 1 ファイル形式です。

| フィールド | 型 | 説明 |
|------------|-----|------|
| `productId` | string | 商品 ID |
| `generatedAt` | string | ISO 8601 時刻 |
| `captions` | string[] | 投稿文案の候補（**最大 3 案**を想定） |
| `hashtags` | string[] | ハッシュタグ |
| `thumbnails` | object | キー: `a` / `b`、値: プロジェクト相対 PNG パス |
| `videos` | object | キー: `a` / `b`、値: プロジェクト相対 MP4 パス |

`--skip-metadata` では生成しません。

---

## 5. npm スクリプト

**すべて `video-generator/` で実行**します。

```bash
cd video-generator
```

| コマンド | 内容 |
|----------|------|
| `npm run dev` | Remotion Studio |
| `npm run build` | `remotion bundle` |
| `npm run lint` | ESLint + `tsc` |
| `npm run batch` | メインバッチ（`tsx src/scripts/batch-render.ts`） |
| `npm run tts` | 動画スクリプト JSON → **edge-tts** 結合ナレーション `tmp/audio/{id}-narration.mp3` + SRT |
| `npm run tts:openai` | 1 商品 OpenAI TTS（`generate-speech.ts`・従来） |
| `npm run captions` | 1 商品だけ字幕生成（`generate-captions.ts`） |
| `npm run fetch` | YouTube URL → `tmp/audio/{id}.mp3` + 自動字幕 `tmp/subtitles/{id}.ja.json`（任意） |
| `npm run transcribe` | `tmp/audio/*.mp3` → faster-whisper → `tmp/transcripts/{id}.json`（Python・要 `requirements.txt`） |
| `npm run script` | 文字起こし JSON → Ollama / OpenRouter で動画スクリプト `tmp/scripts/{id}.json` |
| `npm run summarize` | 書き起こし JSON → Chat 要約 → `src/data/summarized/{videoId}.json`（`summarize-transcript.ts`） |

---

## 6. `batch-render` CLI 仕様

### 6.1 基本

```bash
cd video-generator
npm run batch -- [データパス.json|csv] [オプション…]
```

- データパスを省略すると **`video-generator/src/data/products.json`**  
- **`--sheet-id` 指定時は先頭に JSON/CSV を置けません**（データソースはシートのみ）

### 6.2 データソース（Google Sheets）

| オプション | 説明 |
|------------|------|
| `--sheet-id <ID>` | スプレッドシート ID（URL の `/d/` と `/edit` の間） |
| `--sheet-name <名前>` または `--sheet-tab <名前>` | タブ名。省略時は**先頭のシート** |
| `--sheet-if-changed` | Drive の `modifiedTime` を `output/.sheet-drive-sync.json` と比較し、**変化がなければバッチ全体をスキップ** |
| `--sheet-if-changed=false` | 上記を無効化 |

**認証:** Service Account の JSON パスを次のいずれかで指定。

- `GOOGLE_APPLICATION_CREDENTIALS`
- `GOOGLE_SERVICE_ACCOUNT_CREDENTIALS`

スプレッドシートは、**1 行目がヘッダー**、**2 行目以降が 1 商品 1 行**。CSV と同じ列名。`id` が空の行はスキップ。SA のメールにスプレッドシートを**共有（閲覧）**すること。

### 6.3 OpenAI / 処理スキップ

| オプション | デフォルト | 説明 |
|------------|------------|------|
| `--skip-tts` | オフ | TTS を行わず既存 mp3 を前提にする |
| `--skip-tts=false` | — | `--skip-tts` を打ち消し |
| `--skip-captions` | オフ | Whisper 字幕を生成・注入しない |
| `--force-recaption` | オフ | 字幕キャッシュがあっても再生成 |
| `--skip-metadata` | オフ | 投稿文案・still・`metadata_*.json` を行わない |
| `--skip-metadata=false` | — | 上記を打ち消し |

### 6.4 並列レンダリング

| オプション | 既定 | 説明 |
|------------|------|------|
| `--concurrency <N>` または `--concurrency=<N>` | `2` | `remotion render` / `still` の**同時実行上限**（1〜64、超過は 64 に制限） |

同時実行数が 1 より大きいとき、`npx` 呼び出しの**リトライ回数**がやや多めになります。

### 6.5 フラグ優先の目安

- `=false` / `=true` / `=0` / `=1` 形式で、複数フラグがある場合も**明示的な false が優先**される実装になっています（`skip-tts` / `skip-captions` / `skip-metadata` / `sheet-if-changed`）。

---

## 7. 補助 CLI

作業ディレクトリは `video-generator/`。

### `generate-speech.ts`（`npm run tts:openai`）

```text
tsx src/scripts/generate-speech.ts --id <商品ID> [--data <products.json>]
```

### `generate-captions.ts`（`npm run captions`）

```text
tsx src/scripts/generate-captions.ts --id <商品ID> [--data <products.json>] [--force]
```

---

## 8. 環境変数

`.env` は **`video-generator/.env`** に置くか、実行前に環境へ設定してください。

| 変数 | 必須の場面 | 説明 |
|------|------------|------|
| `OPENAI_API_KEY` | TTS / 字幕 / 投稿文案を使うとき | OpenAI API |
| `OPENAI_TTS_MODEL` | 任意 | 例: `tts-1-hd` |
| `OPENAI_TTS_VOICE` | 任意 | 例: `nova` |
| `OPENAI_WHISPER_MODEL` | 任意 | 既定想定: `whisper-1` |
| `OPENAI_WHISPER_LANGUAGE` | 任意 | 例: `ja` |
| `OPENAI_SOCIAL_MODEL` | 任意 | 投稿文案用 Chat モデル（例: `gpt-4o-mini`） |
| `GOOGLE_APPLICATION_CREDENTIALS` | Sheet 利用時 | SA JSON の絶対パス |
| `GOOGLE_SERVICE_ACCOUNT_CREDENTIALS` | 同上（代替名） | 上とどちらか |

雛形: **`video-generator/env.example`**

---

## 9. 依存・実行環境

- **Node.js**: `p-limit@4` は `^16` 等を想定（実機は Node 18+ 推奨）
- **Shell**: Windows では `spawnSync("npx", …, { shell: true })` を使用

---

## 10. 運用上の注意

- **並列数**を上げすぎると、ブラウザ相当のレンダラが複数立ち **メモリ・CPU を圧迫**します。まず `--concurrency 2`〜`4` で様子を見ることを推奨します。  
- **同じ `id` の商品**を重複させると、キャッシュや出力ファイルが**上書き**されます。  
- Google Sheet の **`--sheet-if-changed`** は、バッチが**最後まで成功**したあとにキャッシュを更新します。途中失敗時は次回も再実行されます。  

---

## 11. 関連ドキュメント

- 開発フェーズの俯瞰: リポジトリ直下 **`PROJECT_PLAN.md`**
- 環境変数の雛形: **`video-generator/env.example`**
- 実装の起点: **`video-generator/src/scripts/batch-render.ts`**

更新日: 仕様は実装に追随します。差分が出た場合は本ファイルの改訂を検討してください。
