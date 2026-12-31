import { parse } from '@twemoji/parser'
import emojiLibJson from './lib/emoji-lib.json'
import type { EmojiLibJsonType, EmojiParseOptionsType, EmojiType, TwemojiEntity, UEmojiParserType } from './lib/type'

/**
 * Constances
 */
export const DEFAULT_EMOJI_CDN: string = 'https://cdn.jsdelivr.net/gh/jdecked/twemoji@latest/assets/svg/'
export const emojiLibJsonData: EmojiLibJsonType = emojiLibJson

// Match joined emoji before their shorter prefixes, treating keycaps literally.
const unicodePattern = new RegExp(
  Object.keys(emojiLibJsonData)
    .sort((a, b) => b.length - a.length)
    .map((emoji) => emoji.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|'),
  'g'
)

/**
 * Parse text with emoji support
 * @return {string}
 */
const uEmojiParser: UEmojiParserType = {
  getEmojiObjectByShortcode(shortcode: string): EmojiType | undefined {
    shortcode = shortcode.replace(/:/g, '')
    if (
      emojiLibJsonData[shortcode] &&
      typeof emojiLibJsonData[shortcode] === 'object' &&
      emojiLibJsonData[shortcode].char
    ) {
      return emojiLibJsonData[shortcode]
    } else {
      const emojiUnicode: string | undefined = Object.keys(emojiLibJsonData).find((emojiUnicodeItem: string): boolean =>
        emojiLibJsonData[emojiUnicodeItem].keywords.includes(shortcode)
      )
      if (emojiUnicode) {
        return emojiLibJsonData[emojiUnicode]
      }
    }
    return undefined
  },
  getDefaultOptions(options?: EmojiParseOptionsType): EmojiParseOptionsType {
    options = {
      emojiCDN: options && Object.getOwnPropertyDescriptor(options, 'emojiCDN') ? String(options.emojiCDN) : undefined,
      parseToHtml:
        options && Object.getOwnPropertyDescriptor(options, 'parseToHtml') ? Boolean(options.parseToHtml) : true,
      parseToUnicode: options ? Boolean(options.parseToUnicode) : false,
      parseToShortcode: options ? Boolean(options.parseToShortcode) : false,
    }
    return options
  },
  __parseEmojiToHtml(text: string, emojiCDN?: string): string {
    const entities: Array<TwemojiEntity> = parse(text)
    let result = ''
    let cursor = 0
    for (const [index, entity] of entities.entries()) {
      if (!entity.url) continue

      const [start, end] = entity.indices
      const next = entities[index + 1]
      // Twemoji may report a trailing variation selector as a separate entity.
      const selector = next && !next.url && next.indices[0] === end && next.text === '\uFE0F' ? next.text : ''
      const emojiUrl = emojiCDN ? entity.url.replace(DEFAULT_EMOJI_CDN, () => emojiCDN) : entity.url
      result += text.slice(cursor, start)
      result += `<img class="emoji" alt="${entity.text}${selector}" src="${emojiUrl}"/>`
      cursor = end + selector.length
    }
    return result + text.slice(cursor)
  },
  parseToHtml(text: string, emojiCDN?: string): string {
    text = this.parseToUnicode(text)
    return this.__parseEmojiToHtml(text, emojiCDN)
  },
  parseToUnicode(text: string): string {
    // Allow `+` and `-` so GitHub-style aliases like :+1: and :-1: parse.
    const emojisRegExp: RegExp = /:([\w+-]+):/g
    const emojisShortcodesList: RegExpMatchArray | null = text.match(emojisRegExp)
    if (emojisShortcodesList) {
      emojisShortcodesList.forEach((shortcode: string) => {
        const emoji = this.getEmojiObjectByShortcode(shortcode)
        if (emoji) {
          // split/join replaces literal occurrences without regex metachar pitfalls (e.g. `+` in `:+1:`).
          text = text.split(shortcode).join(emoji.char)
        }
      })
    }
    return text
  },
  parseToShortcode(text: string): string {
    return text.replace(unicodePattern, (emoji) => `:${emojiLibJsonData[emoji].slug}:`)
  },
  parse(text: string, options?: EmojiParseOptionsType): string {
    const optionsResult: EmojiParseOptionsType = this.getDefaultOptions(options)
    if (typeof text !== 'string') {
      throw new Error('The text parameter should be a string.')
    }

    /**
     * Translate emojis unicodes to shortcodes
     */
    if (!optionsResult.parseToHtml && optionsResult.parseToShortcode) {
      text = this.parseToShortcode(text)
    }

    /**
     * Translate emojis shortcodes to unicodes
     */
    if (optionsResult.parseToHtml || optionsResult.parseToUnicode) {
      text = this.parseToUnicode(text)
    }

    /**
     * Parse emojis to html images
     */
    if (optionsResult.parseToHtml) {
      text = this.__parseEmojiToHtml(text, optionsResult.emojiCDN)
    }
    return text
  },
}

export default uEmojiParser

// CommonJS interop. In the published CJS bundle (Vite library build) this makes
// `require('universal-emoji-parser')` return the parser itself and reattaches the named
// exports, so `require(...).parse(...)`, `.emojiLibJsonData` and `.DEFAULT_EMOJI_CDN` all
// work. Wrapped in try/catch because under a pure-ESM transform (e.g. Vitest importing
// this .ts directly) `module.exports` is a read-only namespace — there the ESM `export
// default` + named exports above already cover consumers, so the throw is safely ignored.
try {
  module.exports = uEmojiParser
  module.exports.emojiLibJsonData = emojiLibJsonData
  module.exports.DEFAULT_EMOJI_CDN = DEFAULT_EMOJI_CDN
} catch {
  /* ESM context (no writable module.exports) — named/default ESM exports apply. */
}
