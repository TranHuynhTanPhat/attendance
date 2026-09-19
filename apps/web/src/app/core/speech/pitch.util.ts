export interface PitchResult {
  /** Tần số cơ bản (Hz). */
  f0: number;
  /** Độ chắc chắn 0–1 (1 = tuần hoàn hoàn hảo). */
  clarity: number;
}

export interface PitchOptions {
  minHz?: number;
  maxHz?: number;
  /** Ngưỡng YIN: nhỏ hơn = khắt khe hơn. */
  threshold?: number;
}

/** Biên độ hiệu dụng (RMS) của một khung mẫu. */
export function rms(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / samples.length);
}

/**
 * Dò cao độ bằng thuật toán YIN (de Cheveigné & Kawahara, 2002) trên một khung mẫu thời gian.
 * Trả về null khi khung vô thanh (im lặng, nhiễu, phụ âm sát). Cần `samples.length ≥ 2 × sampleRate / minHz`
 * để phủ được chu kỳ dài nhất; khung ngắn hơn chỉ dò được các cao độ cao hơn tương ứng.
 * Thuần hàm — kiểm thử bằng sóng sin tổng hợp.
 */
export function detectPitch(
  samples: Float32Array,
  sampleRate: number,
  options: PitchOptions = {},
): PitchResult | null {
  const { minHz = 70, maxHz = 450, threshold = 0.15 } = options;
  const half = Math.floor(samples.length / 2);
  const tauMax = Math.min(half - 1, Math.floor(sampleRate / minHz));
  const tauMin = Math.max(2, Math.floor(sampleRate / maxHz));
  if (tauMax <= tauMin + 2) return null;

  // 1) Hàm sai khác d(τ)
  const diff = new Float32Array(tauMax + 1);
  for (let tau = 1; tau <= tauMax; tau++) {
    let sum = 0;
    for (let j = 0; j < half; j++) {
      const delta = samples[j] - samples[j + tau];
      sum += delta * delta;
    }
    diff[tau] = sum;
  }

  // 2) Chuẩn hoá tích luỹ trung bình (CMND): d'(τ) = d(τ)·τ / Σ d
  const cmnd = new Float32Array(tauMax + 1);
  cmnd[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= tauMax; tau++) {
    running += diff[tau];
    cmnd[tau] = running === 0 ? 1 : (diff[tau] * tau) / running;
  }

  // 3) Cực tiểu cục bộ đầu tiên nằm dưới ngưỡng
  let best = -1;
  for (let tau = tauMin; tau <= tauMax; tau++) {
    if (cmnd[tau] < threshold) {
      while (tau + 1 <= tauMax && cmnd[tau + 1] < cmnd[tau]) tau++;
      best = tau;
      break;
    }
  }
  if (best === -1) return null;

  // 4) Nội suy parabol quanh cực tiểu để có độ phân giải dưới mẫu
  const left = best > 1 ? cmnd[best - 1] : cmnd[best];
  const right = best < tauMax ? cmnd[best + 1] : cmnd[best];
  const denom = left + right - 2 * cmnd[best];
  const shift = denom === 0 ? 0 : (left - right) / (2 * denom);
  return { f0: sampleRate / (best + shift), clarity: 1 - cmnd[best] };
}

/** Chênh lệch nửa cung (semitone) của `hz` so với `reference`. */
export function toSemitones(hz: number, reference: number): number {
  return 12 * Math.log2(hz / reference);
}
