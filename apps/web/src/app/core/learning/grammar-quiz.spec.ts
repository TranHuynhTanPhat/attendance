import { GrammarPoint } from '../models/learning/content.model';
import { buildGrammarPracticeQuestions } from './grammar-quiz';

const point = (id: string, examples: GrammarPoint['examples']): GrammarPoint => ({
  id,
  title: { vi: id },
  pattern: [],
  explanation: { vi: '' },
  commonMistakes: [],
  examples,
});

const audio = { tts: { text: '', lang: 'zh-CN' as const } };

describe('buildGrammarPracticeQuestions', () => {
  const seeded = () => 0.3;

  it('mỗi điểm ngữ pháp có ví dụ một câu hỏi, đáp án đúng luôn nằm trong lựa chọn', () => {
    const points = [
      point('g-1', [
        { level: 2, hanzi: '我们', pinyin: 'wǒmen', meaning: { vi: 'chúng tôi' }, audio },
        { level: 1, hanzi: '你好', pinyin: 'nǐ hǎo', meaning: { vi: 'xin chào' }, audio },
      ]),
      point('g-2', [
        { level: 1, hanzi: '谢谢', pinyin: 'xièxie', meaning: { vi: 'cảm ơn' }, audio },
      ]),
    ];
    const questions = buildGrammarPracticeQuestions(points, seeded);
    expect(questions).toHaveLength(2);
    for (const q of questions) {
      expect(q.type).toBe('mc');
      expect(q.skill).toBe('grammar');
      expect(q.options.map((o) => o.id)).toContain(q.answerId);
      expect(new Set(q.options.map((o) => o.text)).size).toBe(q.options.length);
    }
    // g-1 dùng ví dụ mức 1 (dễ nhất), không phải mức 2.
    expect(questions[0].stem).toContain('你好');
  });

  it('điểm không có ví dụ nào thì bị bỏ qua', () => {
    const points = [point('g-1', [])];
    expect(buildGrammarPracticeQuestions(points, seeded)).toEqual([]);
  });

  it('lựa chọn nhiễu là pinyin đổi thanh, khác đáp án đúng', () => {
    const points = [
      point('g-1', [
        { level: 1, hanzi: '你好', pinyin: 'nǐ hǎo', meaning: { vi: 'xin chào' }, audio },
      ]),
    ];
    const [q] = buildGrammarPracticeQuestions(points, seeded);
    const correct = q.options.find((o) => o.id === q.answerId);
    expect(correct?.text).toBe('nǐ hǎo');
    for (const option of q.options) {
      if (option.id !== q.answerId) expect(option.text).not.toBe('nǐ hǎo');
    }
  });
});
