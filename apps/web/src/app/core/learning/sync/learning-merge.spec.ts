import { MockAttempt } from '../../models/learning/mock-test.model';
import { LearnerSettings } from '../../settings/learner-settings.store';
import { LearningSnapshot } from '../learning-snapshot';
import { DailyStat } from '../progress.store';
import { SrsCard } from '../srs/srs.model';
import {
  mergeProgress,
  mergeSettings,
  mergeSnapshots,
  mergeSrs,
  stableStringify,
} from './learning-merge';

// ── dữ liệu dựng nhanh ──────────────────────────────────────────────────────
const settings = (over: Partial<LearnerSettings> = {}): LearnerSettings => ({
  onboarded: false,
  band: 1,
  dailyNew: 10,
  dialogue: { hanzi: true, pinyin: true, meaning: false },
  dialogueSpeed: 1,
  listenSpeed: 1,
  updatedAt: 0,
  ...over,
});
const day = (over: Partial<DailyStat> = {}): DailyStat => ({
  reviews: 0,
  newCards: 0,
  exercises: 0,
  correct: 0,
  blocks: 0,
  ...over,
});
const card = (wordId: string, over: Partial<SrsCard> = {}): SrsCard => ({
  wordId,
  state: 'new',
  step: 0,
  ease: 2.5,
  intervalDays: 0,
  due: 0,
  reps: 0,
  lapses: 0,
  ...over,
});
const attempt = (id: string, submittedAt: number): MockAttempt =>
  ({
    id,
    testId: 't1',
    band: 1,
    submittedAt,
    durationSec: 600,
    usedSec: 300,
    earned: 5,
    max: 10,
    percent: 50,
    passed: false,
    bySkill: [],
    answers: [],
    auto: false,
  }) as MockAttempt;
const empty = (): LearningSnapshot => ({
  settings: settings(),
  progress: { blocksDone: {}, daily: {}, mockAttempts: [], pronounced: [] },
  srs: { cards: {} },
});
const same = (x: unknown, y: unknown) => expect(stableStringify(x)).toBe(stableStringify(y));

describe('mergeSettings', () => {
  it('bản sửa MUỘN hơn thắng cả khối; máy mới (updatedAt 0) luôn thua máy đã chỉnh', () => {
    const fresh = settings();
    const tuned = settings({ onboarded: true, band: 3, dailyNew: 20, updatedAt: 500 });
    expect(mergeSettings(fresh, tuned)).toEqual(tuned);
    expect(mergeSettings(tuned, fresh)).toEqual(tuned);
    const newer = settings({ band: 5, updatedAt: 900 });
    expect(mergeSettings(tuned, newer).band).toBe(5);
    expect(mergeSettings(newer, tuned).band).toBe(5);
  });

  it('cùng updatedAt mà khác nội dung → chọn xác định (không phụ thuộc thứ tự)', () => {
    const a = settings({ band: 2, updatedAt: 100 });
    const b = settings({ band: 4, updatedAt: 100 });
    expect(mergeSettings(a, b)).toEqual(mergeSettings(b, a));
  });

  it('thiếu updatedAt (dữ liệu cũ) coi như 0; không sửa đối số', () => {
    const legacy = { ...settings({ band: 7 }) } as Partial<LearnerSettings>;
    delete legacy.updatedAt;
    const tuned = settings({ band: 2, updatedAt: 1 });
    expect(mergeSettings(legacy as LearnerSettings, tuned).band).toBe(2);
    const before = JSON.stringify(tuned);
    mergeSettings(tuned, settings());
    expect(JSON.stringify(tuned)).toBe(before);
  });
});

describe('mergeProgress', () => {
  it('bài đã xong: HỢP của hai máy theo từng bài (không mất bài nào)', () => {
    const a = { ...empty().progress, blocksDone: { l1: ['b1'], l2: ['b9'] } };
    const b = { ...empty().progress, blocksDone: { l1: ['b2', 'b1'], l3: ['x'] } };
    expect(mergeProgress(a, b).blocksDone).toEqual({ l1: ['b1', 'b2'], l2: ['b9'], l3: ['x'] });
  });

  it('pronounced: hợp, khử trùng', () => {
    const a = { ...empty().progress, pronounced: ['l1'] };
    const b = { ...empty().progress, pronounced: ['l2', 'l1'] };
    expect(mergeProgress(a, b).pronounced).toEqual(['l1', 'l2']);
  });

  it('thống kê ngày: mỗi trường lấy MAX (đồng bộ lại nhiều lần không nhân đôi số liệu)', () => {
    const a = { ...empty().progress, daily: { '2026-09-18': day({ reviews: 5, blocks: 1 }) } };
    const b = {
      ...empty().progress,
      daily: {
        '2026-09-18': day({ reviews: 3, exercises: 4 }),
        '2026-09-19': day({ reviews: 2 }),
      },
    };
    const m = mergeProgress(a, b);
    expect(m.daily['2026-09-18']).toEqual(day({ reviews: 5, exercises: 4, blocks: 1 }));
    expect(m.daily['2026-09-19']).toEqual(day({ reviews: 2 }));
    same(mergeProgress(m, a), m);
    same(mergeProgress(m, m), m);
  });

  it('lượt thi thử: hợp theo id, mới nhất trước, cắt 50', () => {
    const a = { ...empty().progress, mockAttempts: [attempt('a', 100), attempt('c', 300)] };
    const b = { ...empty().progress, mockAttempts: [attempt('b', 200), attempt('a', 100)] };
    expect(mergeProgress(a, b).mockAttempts.map((x) => x.id)).toEqual(['c', 'b', 'a']);

    const many = (prefix: string, n: number, base: number) =>
      Array.from({ length: n }, (_, i) => attempt(`${prefix}${i}`, base + i));
    const big = mergeProgress(
      { ...empty().progress, mockAttempts: many('x', 40, 1000) },
      { ...empty().progress, mockAttempts: many('y', 40, 2000) },
    ).mockAttempts;
    expect(big).toHaveLength(50);
    expect(big[0].submittedAt).toBe(2039); // giữ các lượt MỚI NHẤT
  });
});

describe('mergeSrs', () => {
  it('thẻ chỉ có ở một máy → giữ nguyên', () => {
    const m = mergeSrs({ cards: { a: card('a') } }, { cards: { b: card('b') } });
    expect(Object.keys(m.cards).sort()).toEqual(['a', 'b']);
  });

  it('cùng một từ: thẻ ôn GẦN ĐÂY hơn (last) thắng — kể cả khi ít lượt ôn hơn', () => {
    const old = card('w', { state: 'review', reps: 9, last: 100, due: 5000 });
    const recent = card('w', { state: 'relearning', reps: 4, last: 200, due: 300 });
    expect(mergeSrs({ cards: { w: old } }, { cards: { w: recent } }).cards['w']).toEqual(recent);
    expect(mergeSrs({ cards: { w: recent } }, { cards: { w: old } }).cards['w']).toEqual(recent);
  });

  it('thẻ đã ôn luôn thắng thẻ "mới" (không bao giờ quay về chưa học)', () => {
    const studied = card('w', { state: 'learning', reps: 1, last: 50 });
    const fresh = card('w');
    expect(mergeSrs({ cards: { w: fresh } }, { cards: { w: studied } }).cards['w']).toEqual(
      studied,
    );
  });

  it('hoà last → nhiều reps hơn; hoà nữa → due xa hơn; hoà hết → xác định', () => {
    const a = card('w', { last: 10, reps: 2, due: 1 });
    const b = card('w', { last: 10, reps: 3, due: 0 });
    expect(mergeSrs({ cards: { w: a } }, { cards: { w: b } }).cards['w'].reps).toBe(3);
    const c = card('w', { last: 10, reps: 3, due: 9 });
    expect(mergeSrs({ cards: { w: b } }, { cards: { w: c } }).cards['w'].due).toBe(9);
    const d = card('w', { last: 10, reps: 3, due: 9, ease: 2.1 });
    same(
      mergeSrs({ cards: { w: c } }, { cards: { w: d } }),
      mergeSrs({ cards: { w: d } }, { cards: { w: c } }),
    );
  });
});

// ── tính chất trên dữ liệu ngẫu nhiên (PRNG có seed → tái lập được) ──────────
function prng(seed: number) {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32;
}
const subset = <T>(r: () => number, xs: readonly T[]) => xs.filter(() => r() < 0.5);
const pick = <T>(r: () => number, xs: readonly T[]) => xs[Math.floor(r() * xs.length)];

function randomSnapshot(r: () => number): LearningSnapshot {
  const lessons = ['l1', 'l2', 'l3'];
  const blocks = ['b1', 'b2', 'b3', 'b4'];
  const days = ['2026-09-10', '2026-09-11', '2026-09-12', '2026-09-13'];
  const words = ['w1', 'w2', 'w3', 'w4', 'w5', 'w6'];
  const attemptPool = ['t-a', 't-b', 't-c', 't-d', 't-e'];
  return {
    settings: settings({
      onboarded: r() < 0.5,
      band: pick(r, [1, 2, 3, 4] as const),
      dailyNew: pick(r, [5, 10, 20]),
      listenSpeed: pick(r, [0.6, 0.75, 1]),
      updatedAt: pick(r, [0, 100, 100, 200, 300]), // có hoà để thử nhánh phá hoà
    }),
    progress: {
      blocksDone: Object.fromEntries(
        subset(r, lessons).map((l) => [l, subset(r, blocks)]),
      ) as Record<string, string[]>,
      daily: Object.fromEntries(
        subset(r, days).map((d) => [
          d,
          day({
            reviews: Math.floor(r() * 9),
            newCards: Math.floor(r() * 4),
            blocks: Math.floor(r() * 3),
          }),
        ]),
      ),
      // cùng id ⇒ cùng nội dung (một lượt thi thật thì giống nhau ở mọi máy)
      mockAttempts: subset(r, attemptPool).map((id) =>
        attempt(id, 1000 + attemptPool.indexOf(id) * 10),
      ),
      pronounced: subset(r, lessons),
    },
    srs: {
      cards: Object.fromEntries(
        subset(r, words).map((w) => [
          w,
          card(w, {
            state: pick(r, ['new', 'learning', 'review'] as const),
            reps: Math.floor(r() * 4),
            due: pick(r, [0, 50, 500]),
            lapses: Math.floor(r() * 3),
            ...(r() < 0.6 ? { last: pick(r, [100, 200, 300]) } : {}),
          }),
        ]),
      ),
    },
  };
}

describe('tính chất của mergeSnapshots (300 bộ dữ liệu ngẫu nhiên)', () => {
  const triples = Array.from({ length: 300 }, (_, i) => {
    const r = prng(i + 1);
    return [randomSnapshot(r), randomSnapshot(r), randomSnapshot(r)] as const;
  });

  it('GIAO HOÁN: merge(a,b) = merge(b,a)', () => {
    for (const [a, b] of triples) same(mergeSnapshots(a, b), mergeSnapshots(b, a));
  });

  it('KẾT HỢP: merge(merge(a,b),c) = merge(a,merge(b,c))', () => {
    for (const [a, b, c] of triples) {
      same(mergeSnapshots(mergeSnapshots(a, b), c), mergeSnapshots(a, mergeSnapshots(b, c)));
    }
  });

  it('LŨY ĐẲNG: gộp lại chính nó hoặc một thành phần của nó không đổi gì', () => {
    for (const [a, b] of triples) {
      const m = mergeSnapshots(a, b);
      same(mergeSnapshots(m, m), m);
      same(mergeSnapshots(m, a), m);
      same(mergeSnapshots(m, b), m);
      same(mergeSnapshots(a, a), mergeSnapshots(a, a)); // xác định
    }
  });

  it('KHÔNG MẤT tiến độ: mọi bài xong, ngày học, thẻ, lượt thi (trong hạn 50) của hai bên đều còn', () => {
    for (const [a, b] of triples) {
      const m = mergeSnapshots(a, b);
      for (const src of [a, b]) {
        for (const [lesson, done] of Object.entries(src.progress.blocksDone)) {
          for (const block of done) expect(m.progress.blocksDone[lesson]).toContain(block);
        }
        for (const [d, stat] of Object.entries(src.progress.daily)) {
          for (const f of Object.keys(stat) as (keyof DailyStat)[]) {
            expect(m.progress.daily[d][f]).toBeGreaterThanOrEqual(stat[f]);
          }
        }
        for (const id of Object.keys(src.srs.cards)) expect(m.srs.cards[id]).toBeDefined();
        for (const at of src.progress.mockAttempts) {
          expect(m.progress.mockAttempts.map((x) => x.id)).toContain(at.id);
        }
        for (const l of src.progress.pronounced) expect(m.progress.pronounced).toContain(l);
      }
    }
  });

  it('thẻ ôn tập chỉ TIẾN, không lùi: thẻ gộp không bao giờ có `last`/`reps` thấp hơn cả hai nguồn', () => {
    for (const [a, b] of triples) {
      const m = mergeSnapshots(a, b);
      for (const id of Object.keys(m.srs.cards)) {
        const sources = [a.srs.cards[id], b.srs.cards[id]].filter(Boolean);
        const bestLast = Math.max(...sources.map((c) => c.last ?? 0));
        expect(m.srs.cards[id].last ?? 0).toBe(bestLast);
      }
    }
  });

  it('cài đặt gộp = đúng một trong hai bản và có updatedAt lớn nhất', () => {
    for (const [a, b] of triples) {
      const m = mergeSnapshots(a, b).settings;
      expect(m.updatedAt).toBe(Math.max(a.settings.updatedAt, b.settings.updatedAt));
      expect([stableStringify(a.settings), stableStringify(b.settings)]).toContain(
        stableStringify(m),
      );
    }
  });

  it('KHÔNG sửa đối số và kết quả không dùng chung tham chiếu với đầu vào', () => {
    for (const [a, b] of triples.slice(0, 60)) {
      const before = [stableStringify(a), stableStringify(b)];
      const m = mergeSnapshots(a, b);
      expect([stableStringify(a), stableStringify(b)]).toEqual(before);
      for (const c of Object.values(m.srs.cards)) {
        expect(Object.values(a.srs.cards)).not.toContain(c);
        expect(Object.values(b.srs.cards)).not.toContain(c);
      }
    }
  });

  it('gộp với dữ liệu rỗng (máy mới) = chính dữ liệu kia (đã chuẩn hoá)', () => {
    for (const [a] of triples.slice(0, 60)) {
      const m = mergeSnapshots(empty(), a);
      same(mergeSnapshots(a, empty()), m);
      expect(Object.keys(m.srs.cards).sort()).toEqual(Object.keys(a.srs.cards).sort());
    }
  });
});

describe('kịch bản hai máy', () => {
  it('máy A học ở nhà, máy B học ở trường (offline) rồi cùng có mạng: cả hai ra cùng kết quả đầy đủ', () => {
    const home = empty();
    home.settings = settings({ onboarded: true, band: 2, updatedAt: 1000 });
    home.progress.blocksDone = { l1: ['vocab'] };
    home.progress.daily = { '2026-09-18': day({ reviews: 12 }) };
    home.srs.cards = { w1: card('w1', { state: 'review', reps: 2, last: 900, due: 5000 }) };

    const school = empty();
    school.progress.blocksDone = { l1: ['grammar'], l2: ['vocab'] };
    school.progress.daily = { '2026-09-19': day({ reviews: 7 }) };
    school.srs.cards = {
      w1: card('w1', { state: 'learning', reps: 1, last: 800 }),
      w2: card('w2', { state: 'learning', reps: 1, last: 850 }),
    };

    const atHome = mergeSnapshots(home, school);
    const atSchool = mergeSnapshots(school, home);
    same(atHome, atSchool);
    expect(atHome.settings.band).toBe(2); // máy trường chưa chỉnh gì → giữ cài đặt của máy nhà
    expect(atHome.progress.blocksDone).toEqual({ l1: ['grammar', 'vocab'], l2: ['vocab'] });
    expect(Object.keys(atHome.progress.daily).sort()).toEqual(['2026-09-18', '2026-09-19']);
    expect(atHome.srs.cards['w1'].last).toBe(900);
    expect(atHome.srs.cards['w2']).toBeDefined();
  });
});
