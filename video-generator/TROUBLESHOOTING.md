# トラブルシューティング（video-generator）

前提チェック: `npm run check`（`src/scripts/check-prerequisites.ts`）。以降は PowerShell を想定した例です。

## yt-dlp が動かない場合

- **症状**: `yt-dlp` が見つからない、`spawn ENOENT`  
- **確認**: `yt-dlp --version`  
- **対処**:  
  - `winget install yt-dlp`  
  - または [yt-dlp Releases](https://github.com/yt-dlp/yt-dlp/releases) から取得し、**PATH** に配置  
- **推奨**: 2024 年末以降のビルド（`yt-dlp -U` で更新）  
- **その他**: 動画が地域限定・会員限定の場合は Cookie やブラウザ拡張が必要なことがあります（[公式の認証まわり](https://github.com/yt-dlp/yt-dlp/wiki/FAQ) を参照）。

## faster-whisper が動かない場合（CUDA / CPU）

- **症状**: `ImportError: faster_whisper`、初回だけ時間がかかる  
- **対処（CPU）**: `FW_DEVICE=cpu`、`FW_COMPUTE_TYPE=int8`（既定に近い）で負荷を抑える。モデルは `FW_MODEL=small` などに下げる。  
- **対処（GPU / CUDA）**: NVIDIA ドライバと CUDA 対応版 PyTorch/CuDNN が揃っているか確認。`FW_DEVICE=cuda`、`FW_COMPUTE_TYPE=float16` 等を試す（環境依存）。  
- **推奨**: faster-whisper **1.0.0 以上**（`pip install -r requirements.txt`）  
- **Python**: 3.10〜3.12 推奨。別インタプリタを使う場合は **`PYTHON`** に `py -3` や `python` のフルパスを指定。  

## Ollama が動かない場合

- **症状**: スクリプト生成で `Ollama HTTP ...` や接続エラー  
- **確認**: `ollama --version`、`ollama list`  
- **対処**:  
  - Ollama アプリを起動し、**`ollama serve`**（サービス）が動いているか確認  
  - モデルを取得: `ollama pull qwen3.5:9b`（`.env` の **`OLLAMA_MODEL`** に合わせる）  
  - **`OLLAMA_BASE_URL`**（既定 `http://localhost:11434`）がプロキシで遮断されていないか  
- **代替**: **OpenRouter のみ**使う場合は `.env` に `LLM_PROVIDER=openrouter` と **`OPENROUTER_API_KEY`** を設定（API キー必須）。

## edge-tts が動かない場合

- **症状**: `pip install edge-tts` を促すエラー、`edge-tts` が PATH にない  
- **確認**: `python -m edge_tts --help` または `edge-tts --help`  
- **対処**:  
  - `pip install -U edge-tts`（**6.1.0 以上**推奨）  
  - Windows では **`py -3 -m edge_tts`** で動くか確認  
- **ffmpeg**: ナレーションの **結合**に **ffmpeg** が必要です。`ffmpeg -version` で確認。  
- **DNS エラー（aiodns 関連）**:  
  - **症状**: `aiodns` が DNS 解決に失敗し `edge-tts` が落ちる（`Could not contact DNS servers` 等）  
  - **対処**: `pip uninstall -y aiodns` で `aiodns` を削除（edge-tts は標準の DNS リゾルバにフォールバックします）  
  - **注意**: 他ツールが `aiodns` を必要とする場合は `pip install aiodns` で戻せます。その場合、edge-tts 実行時に `EDGE_TTS_USE_AIODNS=0` を設定すると回避できることがあります  

## Remotion レンダリングが失敗する場合

- **症状**: `npx remotion render` が exit 非 0、メモリ不足  
- **確認**（プロジェクト直下）:  
  - `npm install`  
  - `npx remotion --version`  
- **対処**:  
  - **`public/audio-cache/{videoId}.mp3`** が存在し、`LandscapeVideo` の props と **`id`** が一致しているか  
  - ディスク空き・ウイルス対策ソフトによる `node.exe` / `ffmpeg` のブロックを確認  
  - 長尺で落ちる場合はタスクマネージャーで **メモリ**を確認し、他アプリを閉じる  

## Windows 特有の問題と解決策

| 問題 | 解決策の例 |
|------|----------------|
| `python` が別バージョンを指す | `py -3` を使うか **`PYTHON`** で明示 |
| 長いパス / 日本語パスで失敗 | プロジェクトを浅いパス（例: `C:\dev\video-generator`）へ移す |
| `npx` が遅い / 失敗 | 同じターミナルで `npm install` 済みか確認、ウイルス対策の例外を検討 |
| 実行ポリシー | スクリプトがブロックされる場合は、実行ポリシーと企業ポリシーを確認 |
| ffmpeg が未認識 | **システム環境変数 Path** に `ffmpeg.exe` のディレクトリを追加し、**ターミナルを開き直す** |

問題が再現する場合は、`npm run check` の出力とエラーメッセージ全文を合わせて記録すると原因切り分けが早くなります。
