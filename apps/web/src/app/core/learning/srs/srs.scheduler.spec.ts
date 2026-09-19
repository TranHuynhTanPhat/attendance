import { DEFAULT_SRS_CONFIG, SrsCard } from './srs.model';
import { DAY_MS, MINUTE_MS, isLeech, newCard, previewIntervals, schedule } from './srs.scheduler';

const NOW = new Date(2026, 8, 19, 10, 0).getTime();
const cfg = DEFAULT_SRS_CONFIG;
const review = (over: Partial<SrsCard> = {}): SrsCard => ({
  wordId: 'w',
  state: 'review',
  step: 0,
  ease: 2.5,
  intervalDays: 10,
  due: NOW,
  reps: 5,
  lapses: 0,
  ...over,
});

describe('srs.schedule — thẻ mới / đang học (bước 1 phút, 10 phút)', () => {
  it('thẻ mới + Được → bước 2 (10 phút), chưa lên review', () => {
    const c = schedule(newCard('w', NOW), 'good', NOW);
    expect(c).toMatchObject({ state: 'learning', step: 1, reps: 1 });
    expect(c.due - NOW).toBe(10 * MINUTE_MS);
  });

  it('thẻ mới + Quên → về bước 1 (1 phút)', () => {
    const c = schedule(newCard('w', NOW), 'again', NOW);
    expect(c).toMatchObject({ state: 'learning', step: 0 });
    expect(c.due - NOW).toBe(1 * MINUTE_MS);
  });

  it('thẻ mới + Khó → trung bình hai bước đầu (5,5 phút)', () => {
    expect(schedule(newCard('w', NOW), 'hard', NOW).due - NOW).toBe(5.5 * MINUTE_MS);
  });

  it('thẻ mới + Dễ → lên review ngay với 4 ngày', () => {
    const c = schedule(newCard('w', NOW), 'easy', NOW);
    expect(c).toMatchObject({ state: 'review', intervalDays: 4 });
    expect(c.due - NOW).toBe(4 * DAY_MS);
  });

  it('qua hết các bước bằng Được → tốt nghiệp lên review 1 ngày, giữ hệ số khởi đầu', () => {
    const first = schedule(newCard('w', NOW), 'good', NOW);
    const second = schedule(first, 'good', first.due);
    expect(second).toMatchObject({ state: 'review', intervalDays: 1, ease: 2.5 });
    expect(second.due - first.due).toBe(DAY_MS);
  });

  it('Quên ở bước 2 quay lại bước 1', () => {
    const first = schedule(newCard('w', NOW), 'good', NOW);
    expect(schedule(first, 'again', first.due)).toMatchObject({ state: 'learning', step: 0 });
  });
});

describe('srs.schedule — thẻ đang ôn (review)', () => {
  it('Được → khoảng × hệ số (10 ngày × 2.5 = 25 ngày), hệ số giữ nguyên', () => {
    const c = schedule(review(), 'good', NOW);
    expect(c).toMatchObject({ state: 'review', intervalDays: 25, ease: 2.5 });
    expect(c.due - NOW).toBe(25 * DAY_MS);
  });

  it('Khó → khoảng × 1.2 và giảm hệ số 0.15', () => {
    expect(schedule(review(), 'hard', NOW)).toMatchObject({ intervalDays: 12, ease: 2.35 });
  });

  it('Dễ → khoảng × hệ số × 1.3 và tăng hệ số 0.15', () => {
    const c = schedule(review(), 'easy', NOW);
    expect(c.intervalDays).toBe(33); // round(10 × 2.5 × 1.3)
    expect(c.ease).toBeCloseTo(2.65);
  });

  it('luôn có Khó < Được < Dễ ít nhất 1 ngày dù khoảng rất nhỏ', () => {
    const tiny = review({ intervalDays: 1 });
    const hard = schedule(tiny, 'hard', NOW).intervalDays;
    const good = schedule(tiny, 'good', NOW).intervalDays;
    const easy = schedule(tiny, 'easy', NOW).intervalDays;
    expect(hard).toBeLessThan(good);
    expect(good).toBeLessThan(easy);
  });

  it('Quên → relearning 10 phút, tăng lapses, giảm hệ số 0.2 và về khoảng 1 ngày', () => {
    const c = schedule(review(), 'again', NOW);
    expect(c).toMatchObject({ state: 'relearning', lapses: 1, intervalDays: 1 });
    expect(c.ease).toBeCloseTo(2.3);
    expect(c.due - NOW).toBe(10 * MINUTE_MS);
  });

  it('hệ số không tụt dưới mức sàn 1.3 dù quên nhiều lần', () => {
    let card = review({ ease: 1.35 });
    for (let i = 0; i < 4; i++) card = schedule({ ...card, state: 'review' }, 'again', NOW);
    expect(card.ease).toBe(cfg.minEase);
  });

  it('học lại xong (Được) quay về review với khoảng đã giảm', () => {
    const lapsed = schedule(review({ intervalDays: 30 }), 'again', NOW);
    const back = schedule(lapsed, 'good', lapsed.due);
    expect(back).toMatchObject({ state: 'review', intervalDays: 1 });
  });

  it('khoảng lặp không vượt trần maxIntervalDays', () => {
    expect(schedule(review({ intervalDays: 300 }), 'easy', NOW).intervalDays).toBe(
      cfg.maxIntervalDays,
    );
  });

  it('không sửa thẻ đầu vào (hàm thuần)', () => {
    const c = review();
    const copy = { ...c };
    schedule(c, 'good', NOW);
    expect(c).toEqual(copy);
  });
});

describe('srs.previewIntervals', () => {
  it('cho thẻ mới: 1 phút / 5,5 phút / 10 phút / 4 ngày', () => {
    const p = previewIntervals(newCard('w', NOW), NOW);
    expect(p.again).toBe(1 * MINUTE_MS);
    expect(p.hard).toBe(5.5 * MINUTE_MS);
    expect(p.good).toBe(10 * MINUTE_MS);
    expect(p.easy).toBe(4 * DAY_MS);
  });

  it('cho thẻ review: tăng dần Quên < Khó < Được < Dễ', () => {
    const p = previewIntervals(review(), NOW);
    expect(p.again).toBeLessThan(p.hard);
    expect(p.hard).toBeLessThan(p.good);
    expect(p.good).toBeLessThan(p.easy);
  });
});

describe('srs.isLeech', () => {
  it('từ hay quên khi lapses ≥ ngưỡng (3)', () => {
    expect(isLeech(review({ lapses: 2 }))).toBe(false);
    expect(isLeech(review({ lapses: 3 }))).toBe(true);
  });
});
