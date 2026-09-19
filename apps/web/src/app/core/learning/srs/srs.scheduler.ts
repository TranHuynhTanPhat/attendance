import { DEFAULT_SRS_CONFIG, Rating, RATINGS, SrsCard, SrsConfig } from './srs.model';

export const MINUTE_MS = 60_000;
export const DAY_MS = 86_400_000;

export function newCard(wordId: string, now: number, cfg: SrsConfig = DEFAULT_SRS_CONFIG): SrsCard {
  return {
    wordId,
    state: 'new',
    step: 0,
    ease: cfg.startingEase,
    intervalDays: 0,
    due: now,
    reps: 0,
    lapses: 0,
  };
}

export function isLeech(card: SrsCard, cfg: SrsConfig = DEFAULT_SRS_CONFIG): boolean {
  return card.lapses >= cfg.leechThreshold;
}

/**
 * Xếp lịch lại một thẻ sau khi người học tự đánh giá (Quên / Khó / Được / Dễ). Hàm thuần, không có
 * ngẫu nhiên (không "fuzz") nên test được từng con số; `now` được truyền vào để không phụ thuộc giờ thật.
 * Nằm sau interface này để đổi sang FSRS mà không đụng giao diện.
 */
export function schedule(
  card: SrsCard,
  rating: Rating,
  now: number,
  cfg: SrsConfig = DEFAULT_SRS_CONFIG,
): SrsCard {
  const base: SrsCard = { ...card, reps: card.reps + 1, last: now };
  switch (card.state) {
    case 'new':
    case 'learning':
      return learningStep(base, rating, now, cfg.learningStepsMin, cfg, false);
    case 'relearning':
      return learningStep(base, rating, now, cfg.relearningStepsMin, cfg, true);
    case 'review':
      return reviewStep(base, rating, now, cfg);
  }
}

/** Khoảng chờ (ms) tới lần hiện lại tiếp theo cho từng mức — hiện dưới nút đánh giá như Anki. */
export function previewIntervals(
  card: SrsCard,
  now: number,
  cfg: SrsConfig = DEFAULT_SRS_CONFIG,
): Record<Rating, number> {
  const out = {} as Record<Rating, number>;
  for (const rating of RATINGS) out[rating] = schedule(card, rating, now, cfg).due - now;
  return out;
}

const clampDays = (days: number, cfg: SrsConfig) =>
  Math.min(cfg.maxIntervalDays, Math.max(1, Math.round(days)));

function graduate(card: SrsCard, now: number, days: number, cfg: SrsConfig): SrsCard {
  const intervalDays = clampDays(days, cfg);
  return { ...card, state: 'review', step: 0, intervalDays, due: now + intervalDays * DAY_MS };
}

function learningStep(
  card: SrsCard,
  rating: Rating,
  now: number,
  steps: number[],
  cfg: SrsConfig,
  relearning: boolean,
): SrsCard {
  const stay = relearning ? 'relearning' : 'learning';
  const step = card.state === 'new' ? 0 : card.step;
  // Không có bước nào (cấu hình rỗng) → thẻ lên "review" ngay.
  const graduateDays = relearning ? Math.max(1, card.intervalDays) : cfg.graduatingIntervalDays;
  if (steps.length === 0) return graduate(card, now, graduateDays, cfg);

  switch (rating) {
    case 'again':
      return { ...card, state: stay, step: 0, due: now + steps[0] * MINUTE_MS };
    case 'hard': {
      // Như Anki: ở bước đầu, "Khó" chờ trung bình của hai bước đầu (nếu có hai bước).
      const delay =
        step === 0 && steps.length > 1
          ? (steps[0] + steps[1]) / 2
          : steps[Math.min(step, steps.length - 1)];
      return { ...card, state: stay, step, due: now + delay * MINUTE_MS };
    }
    case 'good': {
      const next = step + 1;
      if (next >= steps.length) return graduate(card, now, graduateDays, cfg);
      return { ...card, state: stay, step: next, due: now + steps[next] * MINUTE_MS };
    }
    case 'easy':
      return graduate(card, now, relearning ? graduateDays + 1 : cfg.easyIntervalDays, cfg);
  }
}

function reviewStep(card: SrsCard, rating: Rating, now: number, cfg: SrsConfig): SrsCard {
  const days = card.intervalDays;
  // Ba khoảng lặp được tính từ hệ số hiện tại, bảo đảm Khó < Được < Dễ (mỗi mức ít nhất +1 ngày).
  const hard = clampDays(days * cfg.hardFactor * cfg.intervalModifier, cfg);
  const good = clampDays(Math.max(hard + 1, days * card.ease * cfg.intervalModifier), cfg);
  const easy = clampDays(
    Math.max(good + 1, days * card.ease * cfg.easyBonus * cfg.intervalModifier),
    cfg,
  );

  switch (rating) {
    case 'again': {
      const ease = Math.max(cfg.minEase, card.ease - 0.2);
      const intervalDays = clampDays(days * cfg.lapseIntervalFactor, cfg);
      const lapsed: SrsCard = { ...card, ease, lapses: card.lapses + 1, intervalDays, step: 0 };
      if (cfg.relearningStepsMin.length === 0) return graduate(lapsed, now, intervalDays, cfg);
      return { ...lapsed, state: 'relearning', due: now + cfg.relearningStepsMin[0] * MINUTE_MS };
    }
    case 'hard':
      return graduate({ ...card, ease: Math.max(cfg.minEase, card.ease - 0.15) }, now, hard, cfg);
    case 'good':
      return graduate(card, now, good, cfg);
    case 'easy':
      return graduate({ ...card, ease: card.ease + 0.15 }, now, easy, cfg);
  }
}
