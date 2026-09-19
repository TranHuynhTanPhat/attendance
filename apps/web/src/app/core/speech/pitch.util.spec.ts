import { detectPitch, rms, toSemitones } from './pitch.util';

/** Tín hiệu có `harmonics` họa âm (giống giọng nói hơn sóng sin thuần). */
function tone(freq: number, sampleRate: number, length = 2048, harmonics = 1): Float32Array {
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    for (let h = 1; h <= harmonics; h++)
      out[i] += Math.sin((2 * Math.PI * freq * h * i) / sampleRate) / h;
  }
  return out.map((v) => v * 0.3);
}

/** Nhiễu trắng xác định (LCG) để test không chập chờn. */
function noise(length: number, seed = 42): Float32Array {
  let s = seed;
  return Float32Array.from({ length }, () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return (s / 4294967296 - 0.5) * 0.6;
  });
}

describe('detectPitch (YIN)', () => {
  it.each([
    [200, 16000],
    [120, 44100],
    [350, 44100],
    [90, 48000],
    [440, 48000],
  ])('dò đúng sóng sin %i Hz @ %i Hz trong 1%', (freq, sr) => {
    const result = detectPitch(tone(freq, sr, 4096), sr);
    expect(result).not.toBeNull();
    expect(Math.abs((result as { f0: number }).f0 - freq) / freq).toBeLessThan(0.01);
  });

  it('không nhầm quãng tám với tín hiệu nhiều họa âm (giống giọng thật)', () => {
    for (const freq of [110, 180, 260]) {
      const result = detectPitch(tone(freq, 44100, 4096, 6), 44100);
      expect(Math.abs((result as { f0: number }).f0 - freq) / freq, `${freq} Hz`).toBeLessThan(
        0.02,
      );
    }
  });

  it('sóng tuần hoàn rõ có độ chắc chắn cao', () => {
    expect(
      (detectPitch(tone(200, 44100, 4096), 44100) as { clarity: number }).clarity,
    ).toBeGreaterThan(0.9);
  });

  it('im lặng và nhiễu trắng là VÔ THANH (null), không bịa ra cao độ', () => {
    expect(detectPitch(new Float32Array(4096), 44100)).toBeNull();
    expect(detectPitch(noise(4096), 44100)).toBeNull();
  });

  it('khung quá ngắn để phủ chu kỳ tối thiểu thì trả null thay vì kết quả sai', () => {
    expect(detectPitch(tone(200, 44100, 64), 44100)).toBeNull();
  });

  it('bám theo cao độ tăng dần (chirp 150 → 250 Hz)', () => {
    const sr = 44100;
    const n = 4096;
    const at = (from: number, to: number) => {
      const out = new Float32Array(n);
      let phase = 0;
      for (let i = 0; i < n; i++) {
        const f = from + ((to - from) * i) / n;
        phase += (2 * Math.PI * f) / sr;
        out[i] = Math.sin(phase) * 0.3;
      }
      return out;
    };
    const early = (detectPitch(at(150, 250).subarray(0, 2048), sr) as { f0: number }).f0;
    const late = (detectPitch(at(150, 250).subarray(2048), sr) as { f0: number }).f0;
    expect(late).toBeGreaterThan(early);
  });
});

describe('rms / toSemitones', () => {
  it('RMS của sóng sin biên độ A là A/√2; khung rỗng là 0', () => {
    const wave = tone(200, 44100, 4410).map((v) => (v / 0.3) * 0.5); // biên độ 0.5
    expect(rms(wave)).toBeCloseTo(0.5 / Math.SQRT2, 2);
    expect(rms(new Float32Array(0))).toBe(0);
  });

  it('nửa cung: gấp đôi tần số = +12, cùng tần số = 0', () => {
    expect(toSemitones(400, 200)).toBeCloseTo(12, 6);
    expect(toSemitones(200, 200)).toBe(0);
    expect(toSemitones(100, 200)).toBeCloseTo(-12, 6);
  });
});
