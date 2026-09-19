import { MIN_RMS } from '../../core/speech/recorder.service';
import {
  Analysis,
  CONTOUR_POINTS,
  Frame,
  SyllableTarget,
  WRONG_TONE_CAP,
} from '../../core/speech/tone.util';

export const CALIBRATION_FORMAT = 'attendx-tone-calibration';

/** Ý định của người thu — để script phân biệt "đọc đúng" với "cố ý đọc sai" khi chỉnh ngưỡng. */
export type CalibrationIntent = 'correct' | 'wrong';

/**
 * Một lần thu để hiệu chỉnh thuật toán chấm thanh điệu. CHỈ chứa cao độ (Hz) và năng lượng theo thời gian của từng
 * khung — KHÔNG chứa âm thanh, nên không thể nghe lại được giọng người thu. Tệp chỉ được tải về máy người dùng.
 */
export interface CalibrationRecord {
  format: typeof CALIBRATION_FORMAT;
  version: 1;
  createdAt: string;
  userAgent: string;
  /** Nhãn tự đặt, KHÔNG dùng tên thật: vd "nữ-25-laptop", "nam-40-tai-nghe". */
  speaker: string;
  intent: CalibrationIntent;
  word: { hanzi: string; pinyin: string; syllables: SyllableTarget[] };
  durationMs: number;
  frames: Frame[];
  /** Ngưỡng đang dùng khi thu — để biết kết quả `result` ứng với bản mã nào. */
  thresholds: { wrongToneCap: number; minRms: number; contourPoints: number };
  /** Kết quả chấm lúc thu (script sẽ chấm LẠI từ `frames` bằng mã hiện tại). */
  result:
    | {
        ok: true;
        overall: number | null;
        syllables: {
          text: string;
          expected: number;
          detected: number | null;
          score: number | null;
          error: number | null;
        }[];
      }
    | { ok: false; reason: string };
}

export interface CalibrationInput {
  speaker: string;
  intent: CalibrationIntent;
  word: { hanzi: string; pinyin: string };
  targets: readonly SyllableTarget[];
  frames: readonly Frame[];
  durationMs: number;
  analysis: Analysis | null;
  now?: Date;
  userAgent?: string;
}

export function buildCalibrationRecord(input: CalibrationInput): CalibrationRecord {
  const { analysis } = input;
  return {
    format: CALIBRATION_FORMAT,
    version: 1,
    createdAt: (input.now ?? new Date()).toISOString(),
    userAgent: input.userAgent ?? (typeof navigator === 'undefined' ? '' : navigator.userAgent),
    speaker: input.speaker.trim() || 'khong-ro',
    intent: input.intent,
    word: {
      hanzi: input.word.hanzi,
      pinyin: input.word.pinyin,
      syllables: input.targets.map((t) => ({ ...t })),
    },
    durationMs: Math.round(input.durationMs),
    // Làm tròn để tệp gọn: cao độ 0,1 Hz và năng lượng 5 chữ số là dư cho việc chỉnh ngưỡng.
    frames: input.frames.map((f) => ({
      t: Math.round(f.t),
      rms: Math.round(f.rms * 1e5) / 1e5,
      f0: f.f0 === null ? null : Math.round(f.f0 * 10) / 10,
    })),
    thresholds: { wrongToneCap: WRONG_TONE_CAP, minRms: MIN_RMS, contourPoints: CONTOUR_POINTS },
    result: !analysis
      ? { ok: false, reason: 'no-analysis' }
      : analysis.ok
        ? {
            ok: true,
            overall: analysis.overall,
            syllables: analysis.syllables.map((s) => ({
              text: s.target.text,
              expected: s.target.actual,
              detected: s.score?.detected ?? null,
              score: s.score?.score ?? null,
              error: s.score ? Math.round(s.score.error * 100) / 100 : null,
            })),
          }
        : { ok: false, reason: analysis.reason },
  };
}

/** Tên tệp không có ký tự lạ: nhãn người nói + từ + thời điểm. */
export function calibrationFileName(record: CalibrationRecord): string {
  const slug = (text: string) =>
    text
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase() || 'x';
  const stamp = record.createdAt.replace(/[^0-9]/g, '').slice(0, 14);
  return `tone-${slug(record.speaker)}-${slug(record.word.pinyin)}-${record.intent}-${stamp}.json`;
}

/** Tỉ lệ khung có cao độ trong các khung đủ lớn để dò (mức "hữu thanh" thực tế mà thuật toán thấy). */
export function voicedRatio(frames: readonly Frame[]): number {
  const audible = frames.filter((f) => f.rms >= MIN_RMS);
  if (audible.length === 0) return 0;
  return audible.filter((f) => f.f0 !== null).length / audible.length;
}
