import { Exam } from './exam.entity';
import { ExamSubmission, ExamSubmissionStatus } from './exam-submission.entity';
import {
  computeAvailability,
  isValidWindow,
  summarizeAttempts,
} from './exam-attempts';

const at = (iso: string) => new Date(iso);
const exam = (
  over: Partial<Pick<Exam, 'openAt' | 'closeAt' | 'maxAttempts'>> = {},
) =>
  ({ maxAttempts: 1, openAt: null, closeAt: null, ...over }) as unknown as Exam;
const sub = (
  attemptNumber: number,
  status: ExamSubmissionStatus,
  totalScore: number | null,
) => ({ attemptNumber, status, totalScore }) as unknown as ExamSubmission;

describe('computeAvailability', () => {
  const now = at('2026-09-19T10:00:00Z');
  const window = {
    openAt: at('2026-09-19T08:00:00Z'),
    closeAt: at('2026-09-19T12:00:00Z'),
  };

  it('trong cửa sổ và còn lượt → open', () => {
    expect(
      computeAvailability(window, { used: 0, allowed: 1, extra: 0 }, now),
    ).toBe('open');
  });

  it('không giới hạn thời gian → open', () => {
    expect(
      computeAvailability(exam(), { used: 0, allowed: 1, extra: 0 }, now),
    ).toBe('open');
  });

  it('trước openAt → not_open, sau closeAt → closed', () => {
    const c = { used: 0, allowed: 1, extra: 0 };
    expect(computeAvailability(window, c, at('2026-09-19T07:59:59Z'))).toBe(
      'not_open',
    );
    expect(computeAvailability(window, c, at('2026-09-19T12:00:01Z'))).toBe(
      'closed',
    );
  });

  it('hết lượt được xét TRƯỚC cửa sổ thời gian', () => {
    expect(
      computeAvailability(window, { used: 1, allowed: 1, extra: 0 }, now),
    ).toBe('no_attempts_left');
    expect(
      computeAvailability(
        window,
        { used: 1, allowed: 1, extra: 0 },
        at('2027-01-01T00:00:00Z'),
      ),
    ).toBe('no_attempts_left');
  });

  it('được mở lại (extra > 0) thì bỏ qua cửa sổ — kể cả khi chưa dùng lượt thường nào (không lệch một)', () => {
    const closed = at('2026-09-20T00:00:00Z');
    // maxAttempts 1 + 1 lượt cấp thêm = 2 lượt, chưa dùng lượt nào, đề đã đóng
    expect(
      computeAvailability(window, { used: 0, allowed: 2, extra: 1 }, closed),
    ).toBe('open');
    // đã dùng 1, còn 1 lượt cấp thêm
    expect(
      computeAvailability(window, { used: 1, allowed: 2, extra: 1 }, closed),
    ).toBe('open');
    // dùng hết cả lượt cấp thêm
    expect(
      computeAvailability(window, { used: 2, allowed: 2, extra: 1 }, closed),
    ).toBe('no_attempts_left');
  });
});

describe('isValidWindow', () => {
  it('chỉ đòi closeAt > openAt khi có đủ hai mốc', () => {
    expect(isValidWindow(null, null)).toBe(true);
    expect(isValidWindow(at('2026-01-01T00:00:00Z'), null)).toBe(true);
    expect(isValidWindow(null, at('2026-01-01T00:00:00Z'))).toBe(true);
    expect(
      isValidWindow(at('2026-01-01T00:00:00Z'), at('2026-01-02T00:00:00Z')),
    ).toBe(true);
    expect(
      isValidWindow(at('2026-01-02T00:00:00Z'), at('2026-01-02T00:00:00Z')),
    ).toBe(false);
    expect(
      isValidWindow(at('2026-01-03T00:00:00Z'), at('2026-01-02T00:00:00Z')),
    ).toBe(false);
  });
});

describe('summarizeAttempts', () => {
  const G = ExamSubmissionStatus.GRADED;
  const R = ExamSubmissionStatus.GRADING;

  it('chưa làm: 0 lượt, không có điểm', () => {
    expect(summarizeAttempts(exam({ maxAttempts: 3 }), [], 0)).toMatchObject({
      mySubmission: null,
      attemptsUsed: 0,
      attemptsAllowed: 3,
      bestScore: null,
      availability: 'open',
    });
  });

  it('lượt gần nhất = số lượt lớn nhất (không phụ thuộc thứ tự mảng); điểm cao nhất chỉ tính lượt ĐÃ CHẤM', () => {
    const s = summarizeAttempts(
      exam({ maxAttempts: 3 }),
      [sub(3, R, null), sub(1, G, 40), sub(2, G, 70)],
      0,
    );
    expect(s.mySubmission?.attemptNumber).toBe(3);
    expect(s.attemptsUsed).toBe(3);
    expect(s.bestScore).toBe(70);
    expect(s.availability).toBe('no_attempts_left');
  });

  it('điểm 0 vẫn là điểm (không bị coi như chưa có)', () => {
    expect(
      summarizeAttempts(exam({ maxAttempts: 2 }), [sub(1, G, 0)], 0).bestScore,
    ).toBe(0);
  });

  it('lượt cấp thêm làm tăng số lượt được phép', () => {
    const s = summarizeAttempts(exam(), [sub(1, G, 5)], 1);
    expect(s.attemptsAllowed).toBe(2);
    expect(s.availability).toBe('open');
  });
});
