import {
  normalizeAnswer,
  numberedToMarked,
  stripTones,
  syllablesOf,
  toneOf,
  tokenizePinyin,
} from './pinyin.util';

describe('pinyin.util', () => {
  describe('toneOf', () => {
    it.each([
      ['mā', 1],
      ['má', 2],
      ['mǎ', 3],
      ['mà', 4],
      ['ma', 5],
      ['nǚ', 3],
      ['lǜ', 4],
      ['lüe', 5],
      ['Lǐ', 3], // chữ hoa
      ['ni3', 3], // số đứng cuối
      ['ma5', 5],
    ])('%s → thanh %i', (syllable, tone) => {
      expect(toneOf(syllable)).toBe(tone);
    });
  });

  describe('tokenizePinyin / syllablesOf', () => {
    it('tách âm tiết, khoảng trắng và dấu câu nhưng giữ đủ để dựng lại', () => {
      const text = 'nǐ hǎo, wǒ shì Lǐ Míng.';
      const tokens = tokenizePinyin(text);
      expect(tokens.map((t) => t.text).join('')).toBe(text);
      expect(tokens.filter((t) => t.syllable).map((t) => t.text)).toEqual([
        'nǐ',
        'hǎo',
        'wǒ',
        'shì',
        'Lǐ',
        'Míng',
      ]);
      expect(tokens.find((t) => t.text === 'hǎo')?.tone).toBe(3);
      expect(tokens.find((t) => t.text === ',')?.syllable).toBe(false);
    });

    it('syllablesOf bỏ dấu câu và khoảng trắng', () => {
      expect(syllablesOf('nǐ hǎo ma?')).toEqual(['nǐ', 'hǎo', 'ma']);
      expect(syllablesOf('')).toEqual([]);
    });
  });

  describe('numberedToMarked', () => {
    it.each([
      ['ni3 hao3', 'nǐ hǎo'],
      ['ma1', 'mā'],
      ['lv4', 'lǜ'],
      ['nu:3', 'nǚ'],
      ['hui4', 'huì'], // dấu đặt trên nguyên âm cuối (i)
      ['liu2', 'liú'],
      ['gou3', 'gǒu'], // "ou" → dấu trên o
      ['mei2', 'méi'], // e trước i
      ['xie4 xie5', 'xiè xie'], // thanh nhẹ bỏ số
      ['Li3', 'Lǐ'],
    ])('%s → %s', (input, expected) => {
      expect(numberedToMarked(input)).toBe(expected);
    });

    it('không đụng vào chữ không có số thanh', () => {
      expect(numberedToMarked('nǐ hǎo')).toBe('nǐ hǎo');
      expect(numberedToMarked('abc')).toBe('abc');
    });
  });

  describe('stripTones', () => {
    it('bỏ dấu, số, khoảng trắng và gộp ü/v → u để so đáp án "không tính thanh"', () => {
      expect(stripTones('Nǐ hǎo')).toBe('nihao');
      expect(stripTones('ni3 hao3')).toBe('nihao');
      expect(stripTones('nǚ')).toBe('nu');
      expect(stripTones('nv3')).toBe('nu');
      expect(stripTones("xī'ān")).toBe('xian');
    });
  });

  describe('normalizeAnswer', () => {
    it('bỏ khoảng trắng, đưa toàn chiều rộng về thường, bỏ dấu câu cuối', () => {
      expect(normalizeAnswer(' 我 很 好 。')).toBe('我很好');
      expect(normalizeAnswer('ＡＢＣ！')).toBe('abc');
      expect(normalizeAnswer('吗？')).toBe('吗');
    });
  });
});
