/**
 * ja-g2p.js — 日本語テキスト → Kokoro IPA 変換
 *
 * パイプライン:
 *   漢字+かな → kuromoji（形態素解析 → カタカナ読み）
 *             → wanakana.toRomaji（カタカナ→ローマ字）
 *             → JapaneseG2P.predict（ローマ字→IPA）
 *             → IPA文字列
 *
 * tts.generate(ipaString, {voice: 'jf_alpha'}) に渡す。
 * kokoro-js-ja は j-voice 時にフォネマイズをスキップするバグがあるため、
 * 呼び出し側が事前に IPA へ変換しておく必要がある。
 */

import kuromoji from '@sglkc/kuromoji'
import JapaneseG2P from 'phonemize/ja-g2p'
import { toRomaji } from 'wanakana'

// ── シングルトンキャッシュ ─────────────────────────────────────────────────
let _tokenizer = null
let _g2p = null
let _initPromise = null

/**
 * kuromoji tokenizer と JapaneseG2P を初期化する（初回のみ）。
 * @param {Function} onProgress (loaded, total) → void  辞書DL進捗コールバック
 * @returns {Promise<void>}
 */
export function initJapaneseG2P(onProgress) {
  if (_tokenizer && _g2p) return Promise.resolve()
  if (_initPromise) return _initPromise

  _initPromise = new Promise((resolve, reject) => {
    // public/dict/ に配置した辞書を fetch で取得
    // import.meta.env.BASE_URL は dev=`/`、本番=`./`
    const dicPath = (import.meta.env.BASE_URL || '/') + 'dict/'

    kuromoji
      .builder({ dicPath })
      .build((err, tokenizer) => {
        if (err) return reject(err)
        _tokenizer = tokenizer
        _g2p = new JapaneseG2P()
        resolve()
      })
  })

  return _initPromise
}

/**
 * 日本語テキスト（漢字・かな混じり）を Kokoro 向け IPA 文字列に変換する。
 * initJapaneseG2P() の完了後に呼ぶこと。
 *
 * @param {string} text 日本語入力
 * @returns {string} IPA 文字列（スペース区切りのトークンを結合）
 */
export function japaneseToIPA(text) {
  if (!_tokenizer || !_g2p) {
    throw new Error('japaneseToIPA: G2P が初期化されていません。initJapaneseG2P() を先に呼んでください。')
  }

  const tokens = _tokenizer.tokenize(text)
  const ipaParts = []

  for (const token of tokens) {
    const reading = token.reading

    // 読みなし（記号・数字・未知語など）はスキップ
    if (!reading || reading === '*') continue

    // カタカナ読み → ローマ字（wanakana）
    const romaji = toRomaji(reading)

    // ローマ字 → IPA（JapaneseG2P）
    // predict() 内部で助詞 ha→wa, wo→o, he→e 等を処理
    let ipa = _g2p.predict(romaji)
    // JapaneseG2P は ou→oɯ と分解するが、日本語の「ou」は長母音 oː。
    // 同様に「ou」由来の oɯ を Kokoro が学習した oː に正規化する。
    ipa = ipa.replace(/oɯ/g, 'oː')
    if (ipa) ipaParts.push(ipa)
  }

  return ipaParts.join(' ')
}

/**
 * テキストに日本語（ひらがな・カタカナ・漢字・全角文字）が含まれるか判定。
 * @param {string} text
 * @returns {boolean}
 */
export function containsJapanese(text) {
  return /[　-鿿＀-￯]/.test(text)
}
