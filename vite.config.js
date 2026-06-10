import { defineConfig } from 'vite'
import { readFileSync } from 'fs'
import { resolve, join } from 'path'

// Vite の dev サーバーは .gz ファイルに Content-Encoding: gzip を付ける。
// kuromoji の BrowserDictionaryLoader は fflate で自前展開するため、
// 辞書ファイルは Content-Encoding なしの生バイナリとして配信する必要がある。
function serveDictRaw() {
  return {
    name: 'serve-dict-raw',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url?.split('?')[0] ?? ''
        if (url.startsWith('/dict/') && url.endsWith('.dat.gz')) {
          const filePath = resolve(join('public', url))
          try {
            const data = readFileSync(filePath)
            res.writeHead(200, {
              'Content-Type': 'application/octet-stream',
              'Content-Length': data.length,
            })
            res.end(data)
          } catch {
            next()
          }
          return
        }
        next()
      })
    },
  }
}

export default defineConfig({
  // GitHub Pages では /<repo-name>/ にデプロイされる場合は
  // base を '/kokoro-tts-web/' などに変更してください
  base: './',

  build: {
    outDir: 'dist',
    rollupOptions: {
      // Node.js 専用モジュールはブラウザバンドルから除外
      // (kokoro-js-ja の save() は使わないので実行されない)
      external: [],
    },
  },

  // ブラウザで Node.js グローバルを使うコードへの対応
  define: {
    global: 'globalThis',
  },

  optimizeDeps: {
    // ONNX Runtime Web のような大きなバイナリを含むパッケージを
    // Vite の事前バンドル対象から除外
    exclude: ['onnxruntime-web'],
  },

  plugins: [serveDictRaw()],

  // SharedArrayBuffer を有効にするためのヘッダー
  // (ローカル dev のみ有効 — GitHub Pages では Service Worker で対応)
  server: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
  },
})
