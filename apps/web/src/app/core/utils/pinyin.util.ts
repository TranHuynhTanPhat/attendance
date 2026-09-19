/** Thanh điệu tiếng Trung: 1–4 và 5 (thanh nhẹ). */
export type Tone = 1 | 2 | 3 | 4 | 5;

// Nguyên âm có dấu → thanh điệu. Thứ tự trong chuỗi: a e i o u ü.
const MARKED: Record<Exclude<Tone, 5>, string> = {
  1: 'āēīōūǖ',
  2: 'áéíóúǘ',
  3: 'ǎěǐǒǔǚ',
  4: 'àèìòùǜ',
};
const PLAIN = 'aeiouü';
const TONE_OF_MARK = new Map<string, Tone>();
const MARK_OF = new Map<string, string>(); // `${base}${tone}` → ký tự có dấu

for (const t of [1, 2, 3, 4] as const) {
  [...MARKED[t]].forEach((ch, i) => {
    TONE_OF_MARK.set(ch, t);
    MARK_OF.set(`${PLAIN[i]}${t}`, ch);
  });
}

export interface PinyinToken {
  text: string;
  /** true nếu là một âm tiết (chữ cái), false với khoảng trắng/dấu câu. */
  syllable: boolean;
  tone: Tone;
}

/** Thanh điệu của MỘT âm tiết: theo dấu (nǐ) hoặc theo số cuối (ni3); không có → thanh nhẹ (5). */
export function toneOf(syllable: string): Tone {
  for (const ch of syllable.normalize('NFC').toLowerCase()) {
    const tone = TONE_OF_MARK.get(ch);
    if (tone) return tone;
  }
  const digit = /([1-5])$/.exec(syllable.trim());
  return digit ? (Number(digit[1]) as Tone) : 5;
}

/** Tách chuỗi pinyin thành âm tiết + khoảng trắng + dấu câu, giữ nguyên thứ tự để dựng lại. */
export function tokenizePinyin(text: string): PinyinToken[] {
  const parts = text.match(/[\p{L}\p{M}]+[1-5]?|\s+|[^\p{L}\p{M}\s]+/gu) ?? [];
  return parts.map((part) => {
    const syllable = /^[\p{L}\p{M}]/u.test(part);
    return { text: part, syllable, tone: syllable ? toneOf(part) : 5 };
  });
}

/** Các âm tiết (bỏ dấu câu/khoảng trắng), vd "nǐ hǎo, ma?" → ["nǐ","hǎo","ma"]. */
export function syllablesOf(pinyin: string): string[] {
  return tokenizePinyin(pinyin)
    .filter((t) => t.syllable)
    .map((t) => t.text);
}

/**
 * Đổi pinyin gõ số thành pinyin có dấu: "ni3 hao3" → "nǐ hǎo", "lv4" → "lǜ".
 * Đặt dấu theo quy tắc: a, rồi e, rồi o trong "ou", còn lại nguyên âm cuối.
 */
export function numberedToMarked(input: string): string {
  return input.replace(/([\p{L}:]+)([1-5])/gu, (whole, letters: string, digit: string) => {
    const tone = Number(digit) as Tone;
    const base = letters.toLowerCase().replace(/u:|v/g, 'ü');
    if (tone === 5) return base;

    const chars = [...base];
    let at = chars.indexOf('a');
    if (at < 0) at = chars.indexOf('e');
    if (at < 0 && base.includes('ou')) at = chars.indexOf('o');
    if (at < 0) {
      for (let i = chars.length - 1; i >= 0; i--) {
        if (PLAIN.includes(chars[i])) {
          at = i;
          break;
        }
      }
    }
    if (at < 0) return whole;
    chars[at] = MARK_OF.get(`${chars[at]}${tone}`) ?? chars[at];
    return preserveCase(letters, chars.join(''));
  });
}

function preserveCase(original: string, converted: string): string {
  return original[0] === original[0]?.toUpperCase() && /\p{L}/u.test(original[0])
    ? converted.charAt(0).toUpperCase() + converted.slice(1)
    : converted;
}

/** Bỏ dấu thanh và số, gộp ü→u, bỏ khoảng trắng: dùng để so đáp án pinyin "không tính thanh". */
export function stripTones(pinyin: string): string {
  return pinyin
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[1-5:'\s]/g, '')
    .replace(/v/g, 'u')
    .toLowerCase();
}

/** Chuẩn hoá đáp án gõ tay: bỏ khoảng trắng, đưa dấu câu toàn chiều rộng về thường, bỏ dấu câu cuối. */
export function normalizeAnswer(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/\s+/g, '')
    .replace(/[。.！!？?，,、；;：:]+$/u, '')
    .toLowerCase();
}
