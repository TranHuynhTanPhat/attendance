import { Word } from '../models/learning/content.model';
import { buildIdentifyQuestions } from './writing-identify';

const word = (hanzi: string, pinyin: string, vi: string): Word => ({
  id: `w-${pinyin}`,
  hanzi,
  pinyin,
  band: 1,
  meaning: { vi },
  audio: { tts: { text: hanzi, lang: 'zh-CN' } },
});

describe('buildIdentifyQuestions', () => {
  const words = [
    word('你', 'nǐ', 'bạn'),
    word('好', 'hǎo', 'tốt'),
    word('你好', 'nǐ hǎo', 'xin chào'),
    word('我', 'wǒ', 'tôi'),
  ];
  const seeded = () => 0.3;

  it('chỉ hỏi chữ trùng một từ một chữ, đáp án luôn nằm trong lựa chọn', () => {
    const questions = buildIdentifyQuestions(['你', '好', '们'], words, seeded);
    expect(questions.map((q) => q.char)).toEqual(['你', '好']); // 们 không có từ một chữ
    for (const q of questions) {
      expect(q.options).toContain(q.char);
      expect(new Set(q.options).size).toBe(q.options.length);
      expect(q.options.length).toBeLessThanOrEqual(4);
    }
    expect(questions[0]).toMatchObject({ pinyin: 'nǐ', meaning: { vi: 'bạn' } });
  });

  it('không có từ một chữ hoặc không có chữ nhiễu thì không tạo câu hỏi', () => {
    expect(buildIdentifyQuestions(['你'], [word('你好', 'nǐ hǎo', 'xin chào')], seeded)).toEqual(
      [],
    );
    expect(buildIdentifyQuestions(['你'], [word('你', 'nǐ', 'bạn')], seeded)).toEqual([]);
  });
});
