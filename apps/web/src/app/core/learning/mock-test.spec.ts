import { Exercise } from '../models/learning/exercise.model';
import { MockTest } from '../models/learning/mock-test.model';
import { flattenTest, formatClock, remainingMs, scoreAttempt } from './mock-test';

const q = (id: string, skill: Exercise['skill'], points = 1): Exercise => ({
  id,
  skill,
  points,
  explanation: { vi: 'x' },
  type: 'mc',
  stem: 's',
  options: [
    { id: 'a', text: 'A' },
    { id: 'b', text: 'B' },
  ],
  answerId: 'a',
});
const ok = { correct: true, expected: '' };
const bad = { correct: false, expected: '' };

describe('mock-test — đồng hồ', () => {
  it('remainingMs tính từ mốc kết thúc cố định và không âm', () => {
    expect(remainingMs(10_000, 4_000)).toBe(6_000);
    expect(remainingMs(10_000, 10_000)).toBe(0);
    expect(remainingMs(10_000, 99_999)).toBe(0);
  });

  it('không trôi: mốc kết thúc cố định cho cùng kết quả dù được hỏi bao nhiêu lần / bao lâu một lần', () => {
    const endsAt = 1_000_000;
    // Tab bị treo 5 phút rồi chạy lại: chỉ cần "bây giờ" là biết còn bao nhiêu, không cần đủ số tick.
    expect(remainingMs(endsAt, endsAt - 300_000)).toBe(300_000);
  });

  it.each([
    [600_000, '10:00'],
    [59_000, '0:59'],
    [59_001, '1:00'], // làm tròn lên: không hiện 0:00 khi còn vài trăm ms
    [1, '0:01'],
    [0, '0:00'],
    [-500, '0:00'],
    [3_600_000, '1:00:00'],
    [3_725_000, '1:02:05'],
  ])('formatClock(%i ms) = %s', (ms, text) => {
    expect(formatClock(ms)).toBe(text);
  });
});

describe('mock-test — chấm điểm theo kỹ năng', () => {
  const exercises = [
    q('l1', 'listening'),
    q('l2', 'listening'),
    q('r1', 'reading'),
    q('r2', 'reading', 2),
    q('w1', 'writing'),
  ];

  it('tổng điểm và phân tích từng kỹ năng theo thứ tự nghe → đọc → viết', () => {
    const s = scoreAttempt(exercises, [ok, bad, ok, ok, bad]);
    expect(s.earned).toBe(4); // 1 + 0 + 1 + 2 + 0
    expect(s.max).toBe(6);
    expect(s.percent).toBe(67);
    expect(s.bySkill).toEqual([
      { skill: 'listening', earned: 1, max: 2, percent: 50 },
      { skill: 'reading', earned: 3, max: 3, percent: 100 },
      { skill: 'writing', earned: 0, max: 1, percent: 0 },
    ]);
  });

  it('câu bỏ trống hoặc thiếu kết quả tính là sai', () => {
    expect(scoreAttempt(exercises, []).earned).toBe(0);
    expect(scoreAttempt(exercises, [ok]).earned).toBe(1);
  });

  it('chỉ liệt kê kỹ năng có trong đề', () => {
    const s = scoreAttempt([q('r1', 'reading')], [ok]);
    expect(s.bySkill.map((b) => b.skill)).toEqual(['reading']);
  });

  it('đề rỗng không chia cho 0', () => {
    expect(scoreAttempt([], [])).toEqual({ earned: 0, max: 0, percent: 0, bySkill: [] });
  });
});

describe('mock-test — flattenTest', () => {
  it('trải phẳng các phần và gắn tên phần cho từng câu', () => {
    const test: MockTest = {
      schemaVersion: 1,
      id: 't',
      band: 1,
      title: { vi: 't' },
      durationSec: 60,
      passPercent: 60,
      sections: [
        {
          skill: 'listening',
          title: { vi: 'Nghe' },
          questions: [q('a', 'listening'), q('b', 'listening')],
        },
        { skill: 'reading', title: { vi: 'Đọc' }, questions: [q('c', 'reading')] },
      ],
    };
    const { exercises, sections } = flattenTest(test);
    expect(exercises.map((e) => e.id)).toEqual(['a', 'b', 'c']);
    expect(sections.map((s) => s.vi)).toEqual(['Nghe', 'Nghe', 'Đọc']);
  });
});
