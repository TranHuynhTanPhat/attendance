import {
  CONTOUR_POINTS,
  Frame,
  IDEAL_CONTOURS,
  ScoredTone,
  analyzeUtterance,
  applySandhi,
  despike,
  resample,
  scoreContour,
  segmentUtterance,
  voicedRuns,
  wholeContour,
} from './tone.util';

const HOP = 16;

/** Đường cao độ (Hz) đi theo đúng hình dạng đường chuẩn của một thanh, quanh `base` Hz. */
function contourHz(tone: ScoredTone, base = 200, variant = 0, points = 16): number[] {
  const shape = IDEAL_CONTOURS[tone][variant];
  return Array.from({ length: points }, (_, i) => {
    const x = (i / (points - 1)) * (shape.length - 1);
    const lo = Math.floor(x);
    const st = shape[lo] + (shape[Math.min(shape.length - 1, lo + 1)] - shape[lo]) * (x - lo);
    return base * 2 ** (st / 12);
  });
}

function voiced(startMs: number, hz: number[], rmsAt: (x: number) => number = () => 0.1): Frame[] {
  return hz.map((f0, i) => ({
    t: startMs + i * HOP,
    rms: rmsAt(i / Math.max(1, hz.length - 1)),
    f0,
  }));
}
function quiet(startMs: number, durationMs: number): Frame[] {
  return Array.from({ length: Math.floor(durationMs / HOP) }, (_, i) => ({
    t: startMs + i * HOP,
    rms: 0.001,
    f0: null,
  }));
}
const endOf = (frames: Frame[]) => frames[frames.length - 1].t + HOP;

describe('applySandhi', () => {
  it('3 + 3 → 2 + 3 (thanh đầu đọc như thanh 2), thanh ghi trong từ điển giữ nguyên', () => {
    expect(
      applySandhi([
        { text: 'nǐ', tone: 3 },
        { text: 'hǎo', tone: 3 },
      ]),
    ).toEqual([
      { text: 'nǐ', citation: 3, actual: 2 },
      { text: 'hǎo', citation: 3, actual: 3 },
    ]);
  });

  it('các tổ hợp khác không đổi', () => {
    expect(
      applySandhi([
        { text: 'mā', tone: 1 },
        { text: 'ma', tone: 5 },
      ]).map((s) => s.actual),
    ).toEqual([1, 5]);
    expect(
      applySandhi([
        { text: 'lǎo', tone: 3 },
        { text: 'shī', tone: 1 },
      ]).map((s) => s.actual),
    ).toEqual([3, 1]);
    expect(applySandhi([{ text: 'wǒ', tone: 3 }]).map((s) => s.actual)).toEqual([3]);
  });
});

describe('resample / despike', () => {
  it('resample giữ đúng đầu-cuối và số điểm', () => {
    const out = resample([0, 10], 6);
    expect(out).toHaveLength(6);
    expect(out[0]).toBe(0);
    expect(out[5]).toBe(10);
    expect(out[1]).toBeCloseTo(2);
    expect(resample([], 5)).toEqual([]);
    expect(resample([7], 3)).toEqual([7, 7, 7]);
  });

  it('despike thay điểm nhảy quãng tám (đơn lẻ hoặc hai khung liền) bằng trung vị lân cận', () => {
    expect(Math.max(...despike([200, 202, 400, 204, 206]))).toBeLessThan(300);
    expect(Math.max(...despike([200, 202, 400, 410, 206, 208, 210]))).toBeLessThan(300);
  });

  it('despike: hai điểm nhiễu liền nhau ở gần ĐẦU/CUỐI chuỗi không kéo lệch các điểm tốt bên cạnh', () => {
    expect(despike([200, 202, 400, 410, 206, 208, 210]).slice(0, 2)).toEqual([200, 202]);
    expect(despike([200, 202, 204, 206, 400, 410, 208]).slice(-2)[1]).toBe(208);
    expect(despike([200, 202, 204, 206, 400, 410, 208])[4]).toBeLessThan(300);
  });

  it('despike: chuỗi quá ngắn để lọc thì trả nguyên vẹn (bản sao)', () => {
    const tiny = [200, 400];
    const out = despike(tiny);
    expect(out).toEqual(tiny);
    expect(out).not.toBe(tiny);
  });

  it('despike KHÔNG làm tròn đáy chữ V (thanh 3) và không đụng vào đoạn dốc', () => {
    const vShape = [220, 200, 180, 160, 140, 160, 180, 200, 220];
    expect(despike(vShape)).toEqual(vShape);
    const fall = [300, 280, 260, 240, 220, 200, 180];
    expect(despike(fall)).toEqual(fall);
  });
});

describe('scoreContour', () => {
  it.each([1, 2, 3, 4] as ScoredTone[])(
    'đường cao độ chuẩn của thanh %i được chấm cao và nhận diện đúng',
    (tone) => {
      const s = scoreContour(contourHz(tone), tone);
      expect(s?.detected).toBe(tone);
      expect(s?.score).toBeGreaterThanOrEqual(90);
      expect(s?.shape).toHaveLength(CONTOUR_POINTS);
    },
  );

  it('phân biệt thanh: đọc thanh 2 nhưng cần thanh 4 → điểm thấp và nhận ra là thanh 2', () => {
    const s = scoreContour(contourHz(2), 4);
    expect(s?.detected).toBe(2);
    expect(s?.score).toBeLessThan(35);
  });

  it('đọc lên giọng (thanh 2) khi cần thanh 1 phẳng → nhận ra là thanh 2 và điểm bị chặn ở mức thấp', () => {
    const s = scoreContour(contourHz(2), 1);
    expect(s?.detected).toBe(2);
    expect(s?.score).toBeLessThanOrEqual(40);
  });

  it('thanh sai luôn bị chặn ≤ 40 dù sai số thô nghe "khá gần"; đúng thanh thì không bị chặn', () => {
    for (const [said, expected] of [
      [2, 1],
      [1, 2],
      [3, 2],
      [4, 1],
    ] as [ScoredTone, ScoredTone][]) {
      const s = scoreContour(contourHz(said), expected);
      expect(s?.detected, `${said}→${expected}`).toBe(said);
      expect(s?.score, `${said}→${expected}`).toBeLessThanOrEqual(40);
    }
    expect(scoreContour(contourHz(1), 1)?.score).toBeGreaterThan(90);
  });

  it('thanh 3 chuẩn không bị chấm thấp hơn các thanh đơn điệu (lọc không bào mòn đáy chữ V)', () => {
    const t1 = scoreContour(contourHz(1), 1)?.score as number;
    const t3 = scoreContour(contourHz(3), 3)?.score as number;
    expect(t3).toBeGreaterThanOrEqual(t1 - 5);
  });

  it('thanh 3 "nửa" (chỉ xuống thấp) vẫn được chấp nhận là thanh 3', () => {
    const s = scoreContour(contourHz(3, 200, 1), 3);
    expect(s?.score).toBeGreaterThanOrEqual(85);
  });

  it('ĐỘC LẬP âm vực: giọng trầm (110 Hz) và giọng cao (320 Hz) cùng điểm', () => {
    const low = scoreContour(contourHz(4, 110), 4)?.score as number;
    const high = scoreContour(contourHz(4, 320), 4)?.score as number;
    expect(Math.abs(low - high)).toBeLessThanOrEqual(2);
    expect(low).toBeGreaterThanOrEqual(90);
  });

  it('chịu được một khung dò sai quãng tám giữa đường cong', () => {
    const hz = contourHz(2);
    hz[7] *= 2;
    expect(scoreContour(hz, 2)?.detected).toBe(2);
  });

  it('chịu được nhiễu nhỏ (±3%) mà vẫn nhận đúng thanh', () => {
    const noisy = contourHz(4).map((hz, i) => hz * (1 + (i % 2 === 0 ? 0.03 : -0.03)));
    expect(scoreContour(noisy, 4)?.detected).toBe(4);
  });

  it('không đủ dữ liệu (<4 khung) → null, không đoán bừa', () => {
    expect(scoreContour([200, 210, 220], 2)).toBeNull();
    expect(scoreContour([], 1)).toBeNull();
  });
});

describe('voicedRuns / segmentUtterance', () => {
  it('nối khoảng hụt ngắn: hụt 1 khung (hai khung hữu thanh cách 32ms ≤ 40ms) vẫn là một đoạn', () => {
    const a = voiced(0, contourHz(1, 200, 0, 20)); // 0–304ms
    const oneMissing = a.map((f, i) => (i === 8 ? { ...f, f0: null } : f));
    expect(voicedRuns(oneMissing)).toHaveLength(1);
  });

  it('khoảng hụt từ 3 khung (64ms > 40ms) hoặc khoảng ngắt giữa hai âm tiết thì TÁCH đoạn', () => {
    const a = voiced(0, contourHz(1, 200, 0, 20));
    const threeMissing = a.map((f, i) => (i >= 8 && i <= 10 ? { ...f, f0: null } : f));
    expect(voicedRuns(threeMissing)).toHaveLength(2);

    const b = voiced(endOf(a) + 200, contourHz(1, 200, 0, 20));
    expect(voicedRuns([...a, ...quiet(endOf(a), 200), ...b])).toHaveLength(2);
  });

  it('bỏ đoạn ngắn hơn 80ms (tiếng động)', () => {
    const blip = voiced(0, [200, 200, 200]);
    expect(voicedRuns(blip)).toHaveLength(0);
    expect(segmentUtterance(blip, 1)).toEqual({ ok: false, reason: 'no-voice' });
  });

  it('hai đoạn hữu thanh tách nhau → hai âm tiết theo thứ tự thời gian', () => {
    const a = voiced(0, contourHz(2, 200, 0, 24));
    const b = voiced(endOf(a) + 150, contourHz(4, 200, 0, 24));
    const out = segmentUtterance([...a, ...quiet(endOf(a), 150), ...b], 2);
    expect(out.ok).toBe(true);
    if (out.ok) expect(out.segments[0].startMs).toBeLessThan(out.segments[1].startMs);
  });

  it('âm tiết dính liền (mā ma) được tách tại chỗ năng lượng thấp nhất ở giữa', () => {
    const hz = [...contourHz(1, 220, 0, 20), ...contourHz(1, 200, 0, 20)];
    const frames = voiced(0, hz, (x) => 0.1 - 0.085 * Math.exp(-(((x - 0.5) / 0.05) ** 2)));
    const out = segmentUtterance(frames, 2);
    expect(out.ok).toBe(true);
    if (out.ok) {
      const cut = out.segments[0].endMs;
      expect(Math.abs(cut - frames[20].t)).toBeLessThan(HOP * 4); // gần đúng chỗ giao hai âm tiết
    }
  });

  it('thừa đoạn → giữ các đoạn DÀI nhất (loại tiếng ồn ngắn xen giữa)', () => {
    const a = voiced(0, contourHz(1, 200, 0, 24));
    const noise = voiced(endOf(a) + 100, contourHz(1, 200, 0, 8));
    const b = voiced(endOf(noise) + 100, contourHz(1, 200, 0, 24));
    const out = segmentUtterance(
      [...a, ...quiet(endOf(a), 100), ...noise, ...quiet(endOf(noise), 100), ...b],
      2,
    );
    expect(out.ok).toBe(true);
    if (out.ok) expect(out.segments.map((s) => s.frames.length)).toEqual([24, 24]);
  });

  it('cần 2 âm tiết nhưng chỉ có một đoạn quá ngắn để tách → cannot-split', () => {
    const short = voiced(0, contourHz(1, 200, 0, 8));
    expect(segmentUtterance(short, 2)).toEqual({ ok: false, reason: 'cannot-split' });
  });

  it('không có giọng → no-voice', () => {
    expect(segmentUtterance(quiet(0, 1000), 1)).toEqual({ ok: false, reason: 'no-voice' });
  });
});

describe('analyzeUtterance (你好: nǐ hǎo → 2 + 3 sau biến điệu)', () => {
  const targets = applySandhi([
    { text: 'nǐ', tone: 3 },
    { text: 'hǎo', tone: 3 },
  ]);

  it('đọc đúng (âm 1 lên, âm 2 nhấn xuống-lên) → hai âm tiết đúng thanh, điểm tổng cao', () => {
    const a = voiced(0, contourHz(2, 200, 0, 24));
    const b = voiced(endOf(a) + 120, contourHz(3, 200, 0, 28));
    const result = analyzeUtterance([...a, ...quiet(endOf(a), 120), ...b], targets);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.syllables.map((s) => s.score?.detected)).toEqual([2, 3]);
      expect(result.overall).toBeGreaterThanOrEqual(90);
    }
  });

  it('chấm theo thanh THỰC TẾ: đọc nǐ thành thanh 3 (không biến điệu) bị coi là chưa đúng', () => {
    const a = voiced(0, contourHz(3, 200, 0, 24));
    const b = voiced(endOf(a) + 120, contourHz(3, 200, 0, 28));
    const result = analyzeUtterance([...a, ...quiet(endOf(a), 120), ...b], targets);
    if (!result.ok) throw new Error('phải phân tích được');
    expect(result.syllables[0].target.actual).toBe(2);
    expect(result.syllables[0].score?.detected).toBe(3);
    expect(result.syllables[0].score?.score as number).toBeLessThan(50);
  });

  it('đọc phẳng cả hai âm → âm 1 nhận là thanh 1, điểm tổng thấp', () => {
    const a = voiced(0, contourHz(1, 200, 0, 24));
    const b = voiced(endOf(a) + 120, contourHz(1, 200, 0, 28));
    const result = analyzeUtterance([...a, ...quiet(endOf(a), 120), ...b], targets);
    if (!result.ok) throw new Error('phải phân tích được');
    expect(result.syllables[0].score?.detected).toBe(1);
    expect(result.overall as number).toBeLessThan(60);
  });

  it('thanh nhẹ không chấm; chỉ thanh nhẹ thì overall = null', () => {
    const neutral = applySandhi([
      { text: 'mā', tone: 1 },
      { text: 'ma', tone: 5 },
    ]);
    const a = voiced(0, contourHz(1, 220, 0, 24));
    const b = voiced(endOf(a) + 120, contourHz(1, 200, 0, 12));
    const result = analyzeUtterance([...a, ...quiet(endOf(a), 120), ...b], neutral);
    if (!result.ok) throw new Error('phải phân tích được');
    expect(result.syllables[1].skipped).toBe(true);
    expect(result.overall).not.toBeNull();

    const allNeutral = analyzeUtterance(a, [{ text: 'de', citation: 5, actual: 5 }]);
    expect(allNeutral.ok && allNeutral.overall).toBeNull();
  });

  it('không có giọng / không tách được → báo lý do thay vì chấm bừa', () => {
    expect(analyzeUtterance(quiet(0, 800), targets)).toEqual({ ok: false, reason: 'no-voice' });
    expect(analyzeUtterance(voiced(0, contourHz(1, 200, 0, 8)), targets)).toEqual({
      ok: false,
      reason: 'cannot-split',
    });
  });
});

describe('wholeContour', () => {
  it('trả hình dạng cả lần đọc theo nửa cung quanh trung vị, đúng số điểm yêu cầu', () => {
    const out = wholeContour(voiced(0, contourHz(4, 200, 0, 20)), 24);
    expect(out).toHaveLength(24);
    expect(out?.[0] as number).toBeGreaterThan(0); // thanh 4: bắt đầu cao hơn trung vị
    expect(out?.[23] as number).toBeLessThan(0); // rồi rơi xuống dưới trung vị
  });

  it('bỏ qua khung vô thanh; quá ít khung hữu thanh (<4) thì null', () => {
    expect(wholeContour([...quiet(0, 500), ...voiced(500, [200, 210, 220])])).toBeNull();
    expect(wholeContour(quiet(0, 500))).toBeNull();
    expect(wholeContour([...quiet(0, 200), ...voiced(200, contourHz(1, 200, 0, 10))])).toHaveLength(
      24,
    );
  });
});
