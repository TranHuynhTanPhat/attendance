import { Tone } from '../utils/pinyin.util';
import { toSemitones } from './pitch.util';

/** Một khung phân tích (~16ms). `f0 = null` nghĩa là vô thanh. */
export interface Frame {
  /** Mốc thời gian (ms) tính từ lúc bắt đầu ghi. */
  t: number;
  rms: number;
  f0: number | null;
}

/** Thanh 1–4 là thanh có đường cao độ để chấm; thanh nhẹ (5) không chấm. */
export type ScoredTone = 1 | 2 | 3 | 4;

export interface SyllableTarget {
  text: string;
  /** Thanh ghi trong từ điển (nǐ = 3). */
  citation: Tone;
  /** Thanh thực tế cần đọc sau biến điệu (nǐ hǎo → 2 + 3). */
  actual: Tone;
}

/** Số điểm lấy mẫu của mọi đường cong (sau khi chuẩn hoá thời gian). */
export const CONTOUR_POINTS = 12;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function keyframes(points: [number, number][], n = CONTOUR_POINTS): number[] {
  return Array.from({ length: n }, (_, i) => {
    const x = i / (n - 1);
    for (let k = 1; k < points.length; k++) {
      if (x <= points[k][0]) {
        const [x0, y0] = points[k - 1];
        const [x1, y1] = points[k];
        return lerp(y0, y1, (x - x0) / (x1 - x0));
      }
    }
    return points[points.length - 1][1];
  });
}

export const meanZero = (values: number[]): number[] => {
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  return values.map((v) => v - mean);
};

/**
 * Đường cong cao độ lý tưởng theo nửa cung, đã trừ trung bình (chỉ so HÌNH DẠNG, không so âm vực tuyệt đối
 * vì giọng nam/nữ khác nhau). Thanh 3 có hai dạng hợp lệ: nhấn xuống-lên đầy đủ, hoặc chỉ xuống thấp
 * ("nửa thanh 3", rất phổ biến khi không đứng cuối cụm) — chấm theo dạng gần hơn.
 */
export const IDEAL_CONTOURS: Record<ScoredTone, number[][]> = {
  1: [
    meanZero(
      keyframes([
        [0, 0],
        [1, 0],
      ]),
    ),
  ],
  2: [
    meanZero(
      keyframes([
        [0, -3],
        [1, 3],
      ]),
    ),
  ],
  3: [
    meanZero(
      keyframes([
        [0, 1],
        [0.45, -4],
        [1, 3],
      ]),
    ),
    meanZero(
      keyframes([
        [0, 1],
        [1, -4],
      ]),
    ),
  ],
  4: [
    meanZero(
      keyframes([
        [0, 4],
        [1, -4],
      ]),
    ),
  ],
};

/**
 * Áp dụng biến điệu thanh 3: hai thanh 3 liền nhau thì thanh đầu đọc như thanh 2 (你好 nǐ hǎo → ní hǎo).
 * Các quy tắc 不/一 đã được thể hiện sẵn trong pinyin của nội dung (bú, yí…) nên không xử lý lại ở đây.
 * v1 chỉ hỗ trợ từ 1–2 âm tiết.
 */
export function applySandhi(syllables: { text: string; tone: Tone }[]): SyllableTarget[] {
  return syllables.map((s, i) => {
    const next = syllables[i + 1];
    const actual: Tone = s.tone === 3 && next?.tone === 3 ? 2 : s.tone;
    return { text: s.text, citation: s.tone, actual };
  });
}

/** Lấy mẫu lại `values` thành `n` điểm cách đều theo thời gian bằng nội suy tuyến tính. */
export function resample(values: number[], n = CONTOUR_POINTS): number[] {
  if (values.length === 0) return [];
  if (values.length === 1) return Array.from({ length: n }, () => values[0]);
  return Array.from({ length: n }, (_, i) => {
    const pos = (i / (n - 1)) * (values.length - 1);
    const lo = Math.floor(pos);
    const hi = Math.min(values.length - 1, lo + 1);
    return lerp(values[lo], values[hi], pos - lo);
  });
}

/**
 * Thay điểm lệch quá `maxJump` nửa cung so với trung vị các điểm lân cận (thường do dò nhầm quãng tám) bằng chính
 * trung vị đó. Cố ý KHÔNG lọc trung vị thông thường: nó giữ nguyên đoạn dốc một chiều nhưng làm tròn đáy chữ V,
 * nên thanh 3 (thanh duy nhất không đơn điệu) sẽ luôn bị chấm thấp hơn các thanh còn lại.
 */
export function despike(values: number[], window = 5, maxJump = 4): number[] {
  // Cửa sổ luôn đủ `size` phần tử (dịch vào trong ở hai đầu thay vì cắt ngắn): cửa sổ bị cắt còn chẵn và đủ nhỏ
  // để hai điểm nhiễu liền nhau chiếm trung vị, rồi kéo cả điểm tốt bên cạnh lệch theo.
  const size = Math.min(window, values.length % 2 === 0 ? values.length - 1 : values.length);
  if (size < 3) return [...values];
  const half = Math.floor(size / 2);
  return values.map((value, i) => {
    const start = Math.min(Math.max(0, i - half), values.length - size);
    const median = values.slice(start, start + size).sort((a, b) => a - b)[half];
    return Math.abs(toSemitones(value, median)) > maxJump ? median : value;
  });
}

const rmsError = (a: number[], b: number[]) =>
  Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0) / a.length);

export interface ContourScore {
  /** 0–100: mức khớp với thanh mong đợi. */
  score: number;
  /** Thanh giống nhất với cách bạn vừa đọc. */
  detected: ScoredTone;
  /** Đường cong của bạn (nửa cung, trừ trung bình, 12 điểm). */
  shape: number[];
  /** Đường chuẩn của thanh mong đợi (dạng gần nhất) để vẽ chồng. */
  ideal: number[];
  /** Sai số RMS (nửa cung) tới thanh mong đợi. */
  error: number;
}

/**
 * Trần điểm khi cách đọc giống một thanh KHÁC hơn thanh cần đọc. Không có trần này thì đọc thanh 2 thay cho thanh 1
 * vẫn được ~56 (hai đường cong chỉ cách nhau ~1,7 nửa cung RMS) — người học thấy "gần một nửa" dù sai hẳn thanh.
 */
export const WRONG_TONE_CAP = 40;

/**
 * Chấm một âm tiết: đổi Hz → nửa cung (so với trung vị chính âm tiết đó), lấy mẫu 12 điểm, trừ trung bình rồi
 * so với đường chuẩn. `score = 100·(1 − RMS/4)` (4 nửa cung là sai lệch rõ ràng), giới hạn 0–100,
 * và không quá `WRONG_TONE_CAP` nếu cách đọc giống thanh khác hơn.
 * Cần ≥ 4 khung hữu thanh, ít hơn thì trả null (không đủ dữ liệu để kết luận).
 */
export function scoreContour(voicedHz: number[], expected: ScoredTone): ContourScore | null {
  const clean = despike(voicedHz.filter((hz) => hz > 0));
  if (clean.length < 4) return null;

  const sorted = [...clean].sort((a, b) => a - b);
  const reference = sorted[Math.floor(sorted.length / 2)];
  const shape = meanZero(resample(clean.map((hz) => toSemitones(hz, reference))));

  const nearest = (tone: ScoredTone) =>
    IDEAL_CONTOURS[tone]
      .map((ideal) => ({ ideal, error: rmsError(shape, ideal) }))
      .reduce((best, cur) => (cur.error < best.error ? cur : best));
  const errors = ([1, 2, 3, 4] as ScoredTone[]).map((tone) => ({ tone, ...nearest(tone) }));
  const target = errors.find((e) => e.tone === expected) as (typeof errors)[number];
  const closest = errors.reduce((best, cur) => (cur.error < best.error ? cur : best));
  // Hoà thì nghiêng về thanh cần đọc, để thứ tự 1→4 không quyết định người học đúng hay sai.
  const detected = target.error <= closest.error ? expected : closest.tone;
  const raw = Math.round(100 * (1 - target.error / 4));

  return {
    score: Math.max(0, Math.min(100, detected === expected ? raw : Math.min(raw, WRONG_TONE_CAP))),
    detected,
    shape,
    ideal: target.ideal,
    error: target.error,
  };
}

export interface Segment {
  frames: Frame[];
  startMs: number;
  endMs: number;
}

const BRIDGE_MS = 40; // khoảng vô thanh ngắn do dò cao độ hụt vẫn coi là liền một âm tiết
const MIN_SEGMENT_MS = 80;

/** Các đoạn hữu thanh liền nhau (cho phép khoảng hụt ngắn), bỏ đoạn quá ngắn. */
export function voicedRuns(frames: readonly Frame[]): Segment[] {
  const runs: Frame[][] = [];
  let current: Frame[] = [];
  let lastVoicedT = -Infinity;
  for (const frame of frames) {
    if (frame.f0 === null) continue;
    if (current.length > 0 && frame.t - lastVoicedT > BRIDGE_MS) {
      runs.push(current);
      current = [];
    }
    current.push(frame);
    lastVoicedT = frame.t;
  }
  if (current.length > 0) runs.push(current);
  return runs
    .map((run) => ({ frames: run, startMs: run[0].t, endMs: run[run.length - 1].t }))
    .filter((seg) => seg.endMs - seg.startMs >= MIN_SEGMENT_MS);
}

/** Tách một đoạn liền thành hai tại chỗ năng lượng thấp nhất ở khoảng giữa (chỗ chuyển âm tiết); null nếu quá ngắn. */
function splitByEnergy(segment: Segment, allFrames: readonly Frame[]): [Segment, Segment] | null {
  const span = segment.endMs - segment.startMs;
  if (span < MIN_SEGMENT_MS * 2 + 40) return null;
  const inMiddle = allFrames.filter(
    (f) => f.t >= segment.startMs + span * 0.25 && f.t <= segment.startMs + span * 0.75,
  );
  if (inMiddle.length === 0) return null;
  const dip = inMiddle.reduce((min, f) => (f.rms < min.rms ? f : min));
  const a = segment.frames.filter((f) => f.t < dip.t);
  const b = segment.frames.filter((f) => f.t > dip.t);
  if (a.length < 3 || b.length < 3) return null;
  return [
    { frames: a, startMs: a[0].t, endMs: a[a.length - 1].t },
    { frames: b, startMs: b[0].t, endMs: b[b.length - 1].t },
  ];
}

export type SegmentOutcome =
  { ok: true; segments: Segment[] } | { ok: false; reason: 'no-voice' | 'cannot-split' };

/**
 * Chia bản ghi thành đúng `count` đoạn tương ứng các âm tiết theo thứ tự thời gian:
 * dư đoạn → giữ các đoạn dài nhất; thiếu đoạn (âm tiết dính liền, vd mā ma) → tách theo chỗ năng lượng thấp.
 */
export function segmentUtterance(frames: readonly Frame[], count: number): SegmentOutcome {
  let segments = voicedRuns(frames);
  if (segments.length === 0) return { ok: false, reason: 'no-voice' };

  if (segments.length > count) {
    const keep = new Set(
      [...segments].sort((a, b) => b.endMs - b.startMs - (a.endMs - a.startMs)).slice(0, count),
    );
    segments = segments.filter((s) => keep.has(s));
  }
  while (segments.length < count) {
    const longest = segments.reduce((best, s) =>
      s.endMs - s.startMs > best.endMs - best.startMs ? s : best,
    );
    const parts = splitByEnergy(longest, frames);
    if (!parts) return { ok: false, reason: 'cannot-split' };
    segments = segments.flatMap((s) => (s === longest ? parts : [s]));
  }
  return { ok: true, segments };
}

export interface SyllableResult {
  target: SyllableTarget;
  /** true: thanh nhẹ, không chấm. */
  skipped: boolean;
  score: ContourScore | null;
}

export type Analysis =
  | { ok: true; syllables: SyllableResult[]; overall: number | null }
  | { ok: false; reason: 'no-voice' | 'cannot-split' | 'too-short' };

/**
 * Phân tích cả lần đọc: tách âm tiết → chấm từng âm tiết theo thanh THỰC TẾ (sau biến điệu).
 * `overall` là trung bình các âm tiết được chấm (null nếu chỉ có thanh nhẹ).
 */
export function analyzeUtterance(
  frames: readonly Frame[],
  targets: readonly SyllableTarget[],
): Analysis {
  const outcome = segmentUtterance(frames, targets.length);
  if (!outcome.ok) return outcome;

  const syllables: SyllableResult[] = targets.map((target, i) => {
    if (target.actual === 5) return { target, skipped: true, score: null };
    const hz = outcome.segments[i].frames.map((f) => f.f0 as number);
    return { target, skipped: false, score: scoreContour(hz, target.actual as ScoredTone) };
  });
  if (syllables.some((s) => !s.skipped && s.score === null))
    return { ok: false, reason: 'too-short' };

  const scored = syllables.filter((s) => s.score).map((s) => (s.score as ContourScore).score);
  return {
    ok: true,
    syllables,
    overall:
      scored.length === 0 ? null : Math.round(scored.reduce((a, b) => a + b, 0) / scored.length),
  };
}

/**
 * Hình dạng cao độ của CẢ lần đọc (nửa cung so với trung vị, `points` điểm) — hiện khi chưa tách được âm tiết
 * để người học vẫn thấy được đường cong của mình. null nếu có quá ít khung hữu thanh.
 */
export function wholeContour(frames: readonly Frame[], points = 24): number[] | null {
  const hz = despike(frames.filter((f) => f.f0 !== null).map((f) => f.f0 as number));
  if (hz.length < 4) return null;
  const median = [...hz].sort((a, b) => a - b)[Math.floor(hz.length / 2)];
  return resample(
    hz.map((v) => toSemitones(v, median)),
    points,
  );
}
