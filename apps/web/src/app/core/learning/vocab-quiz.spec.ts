import { Word } from '../models/learning/content.model';
import { buildVocabRecallQuestions } from './vocab-quiz';

const word = (id: string, vi: string): Word => ({
  id,
  hanzi: id,
  pinyin: id,
  band: 1,
  meaning: { vi },
  audio: { tts: { text: id, lang: 'zh-CN' } },
});

describe('buildVocabRecallQuestions', () => {
  const seeded = () => 0.3;

  it('mỗi từ một câu hỏi, đáp án đúng luôn nằm trong lựa chọn và không lặp id', () => {
    const words = [word('w-1', 'một'), word('w-2', 'hai'), word('w-3', 'ba'), word('w-4', 'bốn')];
    const questions = buildVocabRecallQuestions(words, seeded);
    expect(questions).toHaveLength(4);
    for (const [i, q] of questions.entries()) {
      expect(q.word.id).toBe(words[i].id);
      expect(q.correctId).toBe(words[i].id);
      expect(q.options.map((o) => o.id)).toContain(q.correctId);
      expect(new Set(q.options.map((o) => o.id)).size).toBe(q.options.length);
      expect(q.options.length).toBeLessThanOrEqual(3);
    }
  });

  it('loại nghĩa trùng chữ với đáp án đúng khỏi lựa chọn nhiễu', () => {
    const words = [word('w-1', 'chào'), word('w-2', 'chào'), word('w-3', 'tạm biệt')];
    const questions = buildVocabRecallQuestions(words, seeded);
    const first = questions[0];
    expect(first.options.find((o) => o.id === 'w-2')).toBeUndefined();
    expect(first.options.map((o) => o.id)).toContain('w-3');
  });

  it('chỉ có 1 từ thì câu hỏi không có lựa chọn nhiễu', () => {
    const questions = buildVocabRecallQuestions([word('w-1', 'một')], seeded);
    expect(questions).toEqual([
      {
        word: expect.objectContaining({ id: 'w-1' }),
        options: [{ id: 'w-1', meaning: { vi: 'một' } }],
        correctId: 'w-1',
      },
    ]);
  });
});
