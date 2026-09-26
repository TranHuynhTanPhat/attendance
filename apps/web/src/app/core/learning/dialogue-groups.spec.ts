import { DialogueLine, DialoguePassage } from '../models/learning/content.model';
import { groupDialogueLines } from './dialogue-groups';

const line = (n: number): DialogueLine => ({
  speakerId: n % 2 ? 'a' : 'b',
  hanzi: `句${n}`,
  pinyin: `jù${n}`,
  meaning: { vi: `câu ${n}` },
  audio: { tts: { text: `句${n}`, lang: 'zh-CN' } },
});
const lines = [1, 2, 3, 4, 5].map(line);
const passage = (id: string, fromLine: number, toLine: number): DialoguePassage => ({
  id,
  fromLine,
  toLine,
  audioUrl: `https://x/${id}.mp3`,
});

describe('groupDialogueLines', () => {
  it('mỗi đoạn một khối chứa đúng các câu của nó (chỉ số từ 0 trong lines)', () => {
    const groups = groupDialogueLines(lines, [passage('p1', 1, 2), passage('p2', 3, 5)]);
    expect(groups.map((g) => g.key)).toEqual(['p1', 'p2']);
    expect(groups[0].items.map((x) => x.index)).toEqual([0, 1]);
    expect(groups[1].items.map((x) => x.index)).toEqual([2, 3, 4]);
    expect(groups[1].passage?.audioUrl).toBe('https://x/p2.mp3');
    expect(groups[0].items[1].line).toBe(lines[1]);
  });

  it('sắp theo fromLine dù khai báo lộn xộn', () => {
    const groups = groupDialogueLines(lines, [passage('p2', 3, 5), passage('p1', 1, 2)]);
    expect(groups.map((g) => g.key)).toEqual(['p1', 'p2']);
  });

  it('không có passages → một khối không tiêu đề chứa mọi câu', () => {
    for (const passages of [undefined, []]) {
      const groups = groupDialogueLines(lines, passages);
      expect(groups).toHaveLength(1);
      expect(groups[0].passage).toBeNull();
      expect(groups[0].items).toHaveLength(5);
    }
  });

  it('câu nằm ngoài mọi đoạn được giữ ở khối cuối, không mất câu nào', () => {
    const groups = groupDialogueLines(lines, [passage('p1', 1, 2), passage('p2', 4, 4)]);
    expect(groups.map((g) => g.key)).toEqual(['p1', 'p2', 'rest']);
    expect(groups[2].passage).toBeNull();
    expect(groups[2].items.map((x) => x.index)).toEqual([2, 4]);
    expect(groups.flatMap((g) => g.items).length).toBe(5);
  });

  it('khoảng vượt quá số câu bị cắt gọn, không lỗi', () => {
    const groups = groupDialogueLines(lines, [passage('p1', 4, 99)]);
    expect(groups[0].items.map((x) => x.index)).toEqual([3, 4]);
  });
});
