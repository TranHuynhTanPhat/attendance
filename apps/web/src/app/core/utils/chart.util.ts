export interface NiceScale {
  /** Cận trên tròn của trục (≥ max dữ liệu). */
  max: number;
  step: number;
  ticks: number[];
}

/**
 * Thang trục Y "tròn": 0, 1, 2, 5 × 10ⁿ (vd 0/50/100/150) thay vì số lẻ, luôn bắt đầu từ 0 và bao trọn
 * `max`. Dữ liệu toàn 0 vẫn cho trục 0–4 để đường phẳng không sát mép.
 */
export function niceScale(max: number, targetTicks = 4): NiceScale {
  const safe = Number.isFinite(max) && max > 0 ? max : 0;
  if (safe === 0)
    return {
      max: targetTicks,
      step: 1,
      ticks: Array.from({ length: targetTicks + 1 }, (_, i) => i),
    };

  const rough = safe / targetTicks;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const residual = rough / magnitude;
  const factor = residual <= 1 ? 1 : residual <= 2 ? 2 : residual <= 5 ? 5 : 10;
  const step = Math.max(1, factor * magnitude);
  const top = Math.ceil(safe / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= top + step / 1000; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return { max: top, step, ticks };
}

/** Chỉ số điểm dữ liệu gần `x` nhất (điểm dữ liệu nằm ở các toạ độ `xs` tăng dần) — cho crosshair. */
export function nearestIndex(xs: readonly number[], x: number): number {
  if (xs.length === 0) return -1;
  let best = 0;
  let bestDistance = Math.abs(xs[0] - x);
  for (let i = 1; i < xs.length; i++) {
    const d = Math.abs(xs[i] - x);
    if (d < bestDistance) {
      best = i;
      bestDistance = d;
    }
  }
  return best;
}

/** Nhãn trục X thưa: giữ điểm đầu, điểm cuối và cách đều ở giữa để không chồng chữ. */
export function tickIndexes(count: number, maxLabels: number): number[] {
  if (count <= 0) return [];
  if (count <= maxLabels) return Array.from({ length: count }, (_, i) => i);
  const step = Math.ceil((count - 1) / (maxLabels - 1));
  const out: number[] = [];
  for (let i = 0; i < count - 1; i += step) out.push(i);
  // Điểm cuối luôn có nhãn; bỏ nhãn kế cuối nếu sát nó.
  if (out.length > 1 && count - 1 - out[out.length - 1] < step / 2) out.pop();
  out.push(count - 1);
  return out;
}
