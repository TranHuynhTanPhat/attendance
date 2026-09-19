import { envelope, trimSilence } from './waveform.util';

describe('envelope', () => {
  it('chia thành đúng số khúc và chuẩn hoá đỉnh cao nhất về 1', () => {
    const wave = [0, 0.1, -0.2, 0.05, 0, 0.4, -0.8, 0.2];
    const env = envelope(wave, 4);
    expect(env).toHaveLength(4);
    expect(Math.max(...env)).toBe(1);
    expect(env[3]).toBe(1); // khúc chứa -0.8
    expect(env[0]).toBeCloseTo(0.1 / 0.8);
  });

  it('dùng biên độ TUYỆT ĐỐI (âm cũng tính)', () => {
    expect(envelope([-1, 0, 0, 0], 2)).toEqual([1, 0]);
  });

  it('hai đoạn dài khác nhau vẫn ra cùng số khúc để chồng lên nhau', () => {
    expect(envelope(new Float32Array(1000).fill(0.3), 32)).toHaveLength(32);
    expect(envelope(new Float32Array(37).fill(0.3), 32)).toHaveLength(32);
  });

  it('im lặng / rỗng không chia cho 0', () => {
    expect(envelope(new Float32Array(100), 8)).toEqual(Array(8).fill(0));
    expect(envelope([], 4)).toEqual([0, 0, 0, 0]);
    expect(envelope([1, 2], 0)).toEqual([]);
  });
});

describe('trimSilence', () => {
  it('cắt im lặng ở hai đầu, giữ nguyên phần có tiếng ở giữa', () => {
    const wave = [0, 0.01, 0.02, 0.5, -0.6, 0.4, 0.02, 0, 0.01];
    expect(trimSilence(wave)).toEqual([0.5, -0.6, 0.4]);
  });

  it('không cắt vào chỗ lặng NẰM GIỮA hai phần có tiếng (giữa hai âm tiết)', () => {
    const wave = [0, 0.5, 0, 0, 0, 0.6, 0];
    expect(trimSilence(wave)).toEqual([0.5, 0, 0, 0, 0.6]);
  });

  it('toàn im lặng hoặc rỗng → mảng rỗng (không chia cho 0)', () => {
    expect(trimSilence(new Float32Array(50))).toEqual([]);
    expect(trimSilence([])).toEqual([]);
  });

  it('nhận cả Float32Array', () => {
    expect(trimSilence(Float32Array.from([0, 0, 0.5, 0.5, 0]))).toEqual([0.5, 0.5]);
  });
});
