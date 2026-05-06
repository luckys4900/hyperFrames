# URL → 横型動画 自動生成ガイド

このドキュメントでは、`video-generator` を使って **YouTube URL から説明動画（横型 1920×1080）を自動生成する** 手順をまとめます。詳細な不具合対応は [TROUBLESHOOTING.md](./TROUBLESHOOTING.md) を参照してください。

## プロジェクト概要

本プロジェクトは次の流れで処理します。

1. **音声取得** — `yt-dlp` で YouTube から mp3 を抽出  
2. **文字起こし** — ローカル **faster-whisper**（Python）で日本語転写  
3. **スクリプト生成** — **Ollama** または **OpenRouter** 上の LLM が、シーン分割付きの JSON スクリプトを出力  
4. **ナレーション** — **edge-tts** で読み上げ mp3 と **SRT 字幕**を生成・結合  
5. **レンダリング** — **Remotion** の `LandscapeVideo` コンポジションで MP4 へ書き出し  

一括実行するエントリは **`npm run url`**（`src/scripts/url-pipeline.ts`）です。

### 推奨バージョン（目安）

| 項目 | 推奨 |
|------|------|
| Node.js | 20.x / 22.x（18 LTS でも可） |
| npm | 10.x 以上 |
| yt-dlp | 2024 年末以降のビルド（`yt-dlp -U` で更新） |
| ffmpeg / ffprobe | 6.1 以上（7.x 可） |
| Python | 3.10 〜 3.12 |
| edge-tts | 6.1.0 以上（`requirements.txt`） |
| faster-whisper | 1.0.0 以上 |
| Ollama | 0.5 以降（ローカル LLM 利用時） |

## 前提条件（インストール一覧）

- **Node.js**（上表参照）  
- **yt-dlp**（PATH に配置）  
- **ffmpeg** と **ffprobe**（PATH。Windows では同一パッケージに含まれることが多い）  
- **Python 3** と **`pip install -r requirements.txt`**（`edge-tts` / `faster-whisper`）  
- **Ollama**（既定は `LLM_PROVIDER=ollama`。**OpenRouter のみ**使う場合は必須ではありません）  
- プロジェクト直下で **`npm install`**  

動画パイプライン以外（商品バッチ・シート連携など）を使う場合は **OpenAI API キー**や **Google Service Account** が追加で必要です。変数一覧は **`.env.example`** を参照してください。

## クイックスタート（最短 3 コマンド）

PowerShell の例です。

```powershell
cd video-generator
npm install
npm run url -- --url "https://www.youtube.com/watch?v=YOUR_VIDEO_ID"
```

事前に **環境変数**（Ollama 以外で OpenRouter を使う場合は API キーなど）を設定する場合は、次の **1 行を先に**足してください。

```powershell
Copy-Item .env.example .env   # 必要な変数のみ編集
```

前提ツールの確認だけなら、次で足ります。

```powershell
cd video-generator
npm install
npm run check
```

## よく使う npm スクリプト

| コマンド | 説明 |
|----------|------|
| `npm run check` | `yt-dlp` / ffmpeg / Python / edge-tts / faster-whisper 等の検査 |
| `npm run url` | URL から一括パイプライン（`--skip-tts` 等のオプションあり） |
| `npm run fetch` | 音声取得のみ |
| `npm run transcribe` | ローカル文字起こしのみ |
| `npm run script` | 文字起こし JSON からスクリプト生成のみ |
| `npm run tts` | edge-tts でナレーション + SRT のみ |
| `npm run lint` | ESLint + TypeScript 検査 |

## 各フェーズの詳細

### Phase 1 — 横型 Remotion（Landscape）

- コンポジション ID: **`LandscapeVideo`**（`src/compositions/LandscapeComposition.tsx`）  
- 解像度 **1920×1080**、ナレーション音声の長さに合わせて `calculateLandscapeVideoMetadata` が尺を決定  

### Phase 2 — 音声取得（yt-dlp）

- 出力: `tmp/audio/{videoId}.mp3`  
- **Windows** では `winget install yt-dlp` や公式リリースの配置が一般的です。  

### Phase 3 — 文字起こし（faster-whisper）

- スクリプト: `scripts/py/transcribe_faster_whisper.py`  
- 出力: `tmp/transcripts/{videoId}.json`  
- **GPU** を使う場合は環境変数 **`FW_DEVICE=cuda`** 等（`.env.example` 参照）  

### Phase 4 — スクリプト生成（LLM）

- 入力: 文字起こしテキスト  
- 出力: `tmp/scripts/{videoId}.json`  
- **`LLM_PROVIDER`** で Ollama / OpenRouter を切替（詳細は `.env.example`）  

### Phase 5 — edge-tts ナレーション

- 出力: `tmp/audio/{videoId}-narration.mp3`、`tmp/subtitles/{videoId}-narration.srt`  
- **`EDGE_TTS_VOICE`** / **`EDGE_TTS_RATE`** で声・速度を調整可能  

### 統合パイプライン（`url-pipeline.ts`）

- **`npm run url`** が上記を順に実行し、既定では **`output/{videoId}.mp4`** を生成  
- **`--force`** で中間成果物を破棄して再実行、**`--skip-tts`** 等で段階スキップ  

## トラブルシューティング（要約）

詳細は [TROUBLESHOOTING.md](./TROUBLESHOOTING.md) に記載しています。

- **ダウンロード失敗** → `yt-dlp -U`、ネットワーク、Cookie の要否  
- **文字起こしが遅い / CUDA エラー** → `FW_DEVICE` / `FW_COMPUTE_TYPE`、ドライバ  
- **LLM エラー** → `ollama serve`、`ollama pull`、または OpenRouter のキー  
- **edge-tts 失敗** → `pip install edge-tts`、`python -m edge_tts --help`  
- **Remotion 失敗** → `npx remotion --version`、`npm install`、メモリ  

## 環境変数一覧

**`.env.example`** に全項目と日本語コメントを置いています。主要なものだけ挙げます。

- **LLM**: `LLM_PROVIDER`, `OLLAMA_BASE_URL`, `OLLAMA_MODEL`, `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`  
- **edge / 転写**: `EDGE_TTS_VOICE`, `EDGE_TTS_RATE`, `PYTHON`, `FW_MODEL`, `FW_DEVICE`, `FW_COMPUTE_TYPE`  
- **OpenAI 系（任意）**: `OPENAI_API_KEY`, `OPENAI_WHISPER_*`, `OPENAI_TTS_*`, `OPENAI_SOCIAL_MODEL`  
- **Google Sheets（任意）**: `GOOGLE_APPLICATION_CREDENTIALS` 等  

---

以上で、URL から動画を生成するための利用準備は一通り整います。
