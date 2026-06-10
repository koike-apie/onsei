# onsei — ブラウザで動く日本語音声合成

Kokoro-82M を使って **訪問者のブラウザ内で** 日本語音声を生成する Web アプリです。
サーバー不要・APIキー不要・完全無料。

## 仕組み

```
訪問者のブラウザ
  ↓ 初回のみ HuggingFace Hub からモデル DL（~160 MB）→ キャッシュ保存
  ↓ WebGPU（非対応なら WASM/CPU）で推論
  → 音声再生・ダウンロード
```

テキストや音声データはサーバーに送信されません。

## ローカルで動かす

```bash
# 1. 依存インストール
npm install

# 2. 開発サーバー起動
npm run dev
# → http://localhost:5173 をブラウザで開く

# 3. 本番ビルド
npm run build
# → dist/ フォルダが成果物
```

## GitHub Pages へのデプロイ

### 手順

1. このリポジトリを GitHub に作成（Public）
2. コードを push:
   ```bash
   git init
   git add .
   git commit -m "Initial commit"
   git remote add origin https://github.com/<ユーザー名>/<リポジトリ名>.git
   git push -u origin main
   ```
3. GitHub リポジトリの **Settings → Pages → Source** を
   `GitHub Actions` に設定
4. 数分後 `https://<ユーザー名>.github.io/<リポジトリ名>/` で公開 🎉

以後、`main` ブランチへ push するたびに自動で再ビルド・再デプロイされます。

## vite.config.js の調整

リポジトリ名が `onsei` 以外の場合は `vite.config.js` の `base` を変更:

```js
// リポジトリ名が "my-app" の場合
base: '/my-app/',
```

## 対応ブラウザ

| ブラウザ | WebGPU | WASM フォールバック |
|---|---|---|
| Chrome 113+ / Edge 113+ | ✅ 高速 | — |
| Safari 17.4+ | ✅ 高速 | — |
| Firefox | ❌（デフォルト無効） | ✅ 動作（やや遅い） |
| モバイル Chrome (Android 12+) | ✅ | — |

## 日本語ボイス一覧

| ID | 性別 |
|---|---|
| jf_alpha | 女性 |
| jf_gongitsune | 女性 |
| jf_nezumi | 女性 |
| jf_tebukuro | 女性 |
| jm_kumo | 男性 |

## 使用ライブラリ

- [Kokoro-82M-v1.0-ONNX](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX) — モデル
- [@somniumism/kokoro-js-ja](https://www.npmjs.com/package/@somniumism/kokoro-js-ja) — JS ラッパー（日本語対応）
- [@sglkc/kuromoji](https://www.npmjs.com/package/@sglkc/kuromoji) — 形態素解析（漢字→読み）
- [phonemize](https://www.npmjs.com/package/phonemize) — ローマ字→IPA 変換
- [wanakana](https://www.npmjs.com/package/wanakana) — カタカナ→ローマ字 変換
- [Vite](https://vitejs.dev) — ビルドツール
