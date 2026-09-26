import { AudioRef } from '../../core/models/learning/content.model';
import { Localized } from '../../core/models/learning/hsk.model';
import { Tone } from '../../core/utils/pinyin.util';

export interface ToneReferenceCard {
  tone: Exclude<Tone, 5>;
  hanzi: string;
  pinyin: string;
  meaning: Localized;
  description: Localized;
  example: { hanzi: string; pinyin: string };
}

/**
 * 4 thanh điệu tiếng Trung, minh hoạ bằng bộ ví dụ kinh điển mā/má/mǎ/mà (妈/麻/马/骂) — KHÔNG lấy từ
 * nội dung bài học (mỗi bài chưa chắc có đủ cả 4 thanh) nên dùng chung cho mọi bài, chỉ phát bằng TTS
 * (xem `toneReferenceAudio`). Ví dụ đi kèm mỗi thanh chọn từ vựng đã quen thuộc trong HSK 1.
 */
export const TONE_REFERENCE: readonly ToneReferenceCard[] = [
  {
    tone: 1,
    hanzi: '妈',
    pinyin: 'mā',
    meaning: { vi: 'mẹ', en: 'mom' },
    description: {
      vi: 'Âm cao, đều, kéo dài như đang hát một nốt.',
      en: 'High and level, held steady like a single sung note.',
    },
    example: { hanzi: '妈妈', pinyin: 'māma' },
  },
  {
    tone: 2,
    hanzi: '麻',
    pinyin: 'má',
    meaning: { vi: 'cây gai', en: 'hemp' },
    description: {
      vi: 'Đi lên từ trung bình lên cao, như đang hỏi lại "hả?".',
      en: 'Rises from mid to high pitch, like asking "huh?".',
    },
    example: { hanzi: '什么', pinyin: 'shénme' },
  },
  {
    tone: 3,
    hanzi: '马',
    pinyin: 'mǎ',
    meaning: { vi: 'con ngựa', en: 'horse' },
    description: {
      vi: 'Xuống thấp rồi lên, âm trầm nhất trong 4 thanh.',
      en: 'Dips low then rises — the lowest-pitched of the four tones.',
    },
    example: { hanzi: '你好', pinyin: 'nǐ hǎo' },
  },
  {
    tone: 4,
    hanzi: '骂',
    pinyin: 'mà',
    meaning: { vi: 'mắng, chửi', en: 'to scold' },
    description: {
      vi: 'Đi xuống nhanh và dứt khoát, như đang ra lệnh.',
      en: 'Falls sharply and decisively, like giving a command.',
    },
    example: { hanzi: '谢谢', pinyin: 'xièxie' },
  },
];

/** Nguồn âm thanh (chỉ TTS — bảng này không có file mp3 riêng) cho một chuỗi Hán tự của thẻ. */
export function toneReferenceAudio(text: string): AudioRef {
  return { tts: { text, lang: 'zh-CN' } };
}
