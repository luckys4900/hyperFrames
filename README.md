# hyperFrames

横型動画（Remotion）生成パイプライン。`video-generator` に本体があります。

**GitHub:** [github.com/luckys4900/hyperFrames](https://github.com/luckys4900/hyperFrames)（公開リポジトリ）

```bash
git clone https://github.com/luckys4900/hyperFrames.git
```

マイルストーンタグ（この時点のソースに戻すとき）: `v1.0.0-phases-a-d`

```bash
git fetch --tags
git checkout v1.0.0-phases-a-d
```

## 構成

- `SPEC.md` / `PROJECT_PLAN.md` — 仕様・計画
- `video-generator/` — Remotion・YouTube URL から音声→スクリプト→TTS→レンダー

## クローン後のセットアップ

```bash
cd video-generator
npm ci
copy .env.example .env   # PowerShell: Copy-Item .env.example .env
```

`.env` は Git に含めません。API キーやパスは各自のローカルのみに保存してください。

## トラブル時の戻し方（Git）

特定の時点のソースに戻す:

```bash
git log --oneline -20
git checkout <コミットハッシュ>
# 戻る: git checkout main
```

マイルストーン用にタグを付けてある場合:

```bash
git tag -l
git checkout v1.0.0
```

## ライセンス

リポジトリ内の `package.json` と各ライセンス表記に従ってください。
