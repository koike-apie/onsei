import { KokoroTTS } from '@somniumism/kokoro-js-ja'
import { initJapaneseG2P, japaneseToIPA, containsJapanese } from './ja-g2p.js'

// ── DOM refs ──────────────────────────────────────────────────────────────
const $text      = document.getElementById('text')
const $voice     = document.getElementById('voice')
const $speed     = document.getElementById('speed')
const $genBtn    = document.getElementById('gen-btn')
const $status    = document.getElementById('status')
const $result    = document.getElementById('result')
const $player    = document.getElementById('player')
const $dlBtn     = document.getElementById('dl-btn')
const $badge     = document.getElementById('device-badge')
const $deviceLbl = document.getElementById('device-label')
const $progWrap  = document.getElementById('progress-wrap')
const $progBar   = document.getElementById('progress-bar')
const $progLabel = document.getElementById('progress-label')

// ── State ─────────────────────────────────────────────────────────────────
let tts = null
let currentAudioUrl = null

// ── Helpers ───────────────────────────────────────────────────────────────
function setStatus(msg, type = '') {
  $status.textContent = msg
  $status.className = 'status' + (type ? ' ' + type : '')
}

function setProgress(label, pct) {
  if (pct == null) {
    $progWrap.classList.remove('visible')
    return
  }
  $progWrap.classList.add('visible')
  $progLabel.textContent = label
  $progBar.style.width = pct + '%'
}

async function detectWebGPU() {
  try {
    if (!('gpu' in navigator)) return false
    const adapter = await navigator.gpu.requestAdapter()
    return adapter != null
  } catch {
    return false
  }
}

/**
 * Float32Array + sampleRate → WAV Blob
 */
function toWavBlob(samples, sampleRate) {
  const numSamples = samples.length
  const buf = new ArrayBuffer(44 + numSamples * 2)
  const view = new DataView(buf)

  const write = (offset, str) =>
    [...str].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)))

  write(0, 'RIFF')
  view.setUint32(4, 36 + numSamples * 2, true)
  write(8, 'WAVE')
  write(12, 'fmt ')
  view.setUint32(16, 16, true)       // PCM chunk size
  view.setUint16(20, 1, true)        // PCM format
  view.setUint16(22, 1, true)        // mono
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)        // block align
  view.setUint16(34, 16, true)       // bits per sample
  write(36, 'data')
  view.setUint32(40, numSamples * 2, true)

  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]))
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }

  return new Blob([buf], { type: 'audio/wav' })
}

// ── Model init ────────────────────────────────────────────────────────────
async function initModel() {
  const hasGPU = await detectWebGPU()
  const device = hasGPU ? 'webgpu' : 'wasm'
  const dtype  = hasGPU ? 'fp32' : 'q8'

  // Update device badge
  $badge.className = hasGPU ? 'gpu' : 'cpu'
  $deviceLbl.textContent = hasGPU
    ? 'WebGPU 検出 — GPU で推論'
    : 'WebGPU 非対応 — CPU (WASM) で推論'

  setStatus('モデルをダウンロード中... 初回のみ（2回目以降はキャッシュ）')

  try {
    tts = await KokoroTTS.from_pretrained(
      'onnx-community/Kokoro-82M-v1.0-ONNX',
      {
        dtype,
        device,
        progress_callback: (info) => {
          if (info.status === 'downloading' && info.total > 0) {
            const pct  = Math.round((info.loaded / info.total) * 100)
            const mb   = (info.total / 1024 / 1024).toFixed(0)
            setProgress(
              `モデルをダウンロード中 (${mb} MB)...`,
              pct
            )
          } else if (info.status === 'done') {
            setProgress(null)
          }
        },
      }
    )

    setProgress(null)
    setStatus('準備完了 ✓', 'success')
    $genBtn.disabled = false
  } catch (err) {
    console.error(err)
    setStatus('モデルの読み込みに失敗しました: ' + err.message, 'error')
    return
  }

  // 日本語辞書は独立して読み込む（失敗してもモデルは使える）
  initJapaneseG2P().catch(err => {
    console.warn('[onsei] 日本語辞書の読み込みに失敗:', err)
  })
}

// ── Generate ──────────────────────────────────────────────────────────────
window.generate = async function generate() {
  const text = $text.value.trim()
  if (!text) {
    setStatus('テキストを入力してください', 'error')
    return
  }
  if (!tts) {
    setStatus('モデルが読み込まれていません', 'error')
    return
  }

  $genBtn.disabled = true
  $genBtn.classList.add('loading')
  $result.classList.remove('visible')

  // Revoke previous blob URL
  if (currentAudioUrl) {
    URL.revokeObjectURL(currentAudioUrl)
    currentAudioUrl = null
  }

  setStatus('生成中...')

  try {
    const t0 = performance.now()

    // kokoro-js-ja は j-voice 時にフォネマイズをスキップするバグがある。
    // 日本語テキストは kuromoji+JapaneseG2P で IPA に事前変換してから渡す。
    const voice = $voice.value
    let inputText = text
    if (containsJapanese(text)) {
      try {
        // G2P がまだ未初期化なら完了まで待つ
        await initJapaneseG2P()
        inputText = japaneseToIPA(text)
      } catch (g2pErr) {
        console.warn('[onsei] G2P 変換失敗（生テキストで続行）:', g2pErr)
      }
    }

    const output = await tts.generate(inputText, {
      voice,
      speed: parseFloat($speed.value),
    })

    // output is RawAudio: { audio: Float32Array, sampling_rate: number }
    const samples    = output.audio
    const sampleRate = output.sampling_rate ?? 24000

    const blob = toWavBlob(samples, sampleRate)
    currentAudioUrl = URL.createObjectURL(blob)

    $player.src = currentAudioUrl
    $dlBtn.href = currentAudioUrl
    $result.classList.add('visible')

    const elapsed = ((performance.now() - t0) / 1000).toFixed(1)
    setStatus(`完了 (${elapsed} 秒)`, 'success')
  } catch (err) {
    console.error(err)
    setStatus('生成エラー: ' + err.message, 'error')
  } finally {
    $genBtn.disabled = false
    $genBtn.classList.remove('loading')
  }
}

// ── Key bindings ──────────────────────────────────────────────────────────
$text.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    window.generate()
  }
})

// ── Boot ──────────────────────────────────────────────────────────────────
initModel()
