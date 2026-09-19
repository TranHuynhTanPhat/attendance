/**
 * Đường bao biên độ: chia mẫu thành `buckets` khúc bằng nhau, mỗi khúc lấy biên độ đỉnh, rồi chuẩn hoá về 0–1.
 * Dùng để vẽ sóng âm của người học chồng lên bản mẫu (hai đoạn có độ dài khác nhau vẫn so được vì cùng số khúc).
 */
export function envelope(samples: ArrayLike<number>, buckets: number): number[] {
  if (buckets <= 0 || samples.length === 0)
    return Array.from({ length: Math.max(0, buckets) }, () => 0);
  const size = samples.length / buckets;
  const out: number[] = [];
  for (let b = 0; b < buckets; b++) {
    const from = Math.floor(b * size);
    const to = Math.max(from + 1, Math.floor((b + 1) * size));
    let peak = 0;
    for (let i = from; i < to && i < samples.length; i++)
      peak = Math.max(peak, Math.abs(samples[i]));
    out.push(peak);
  }
  const max = Math.max(...out);
  return max === 0 ? out : out.map((v) => v / max);
}

/**
 * Cắt khoảng im lặng ở hai đầu: giữ từ mẫu đầu tiên đến mẫu cuối cùng có biên độ ≥ `ratio`·đỉnh.
 * Người học thường bắt đầu nói chậm hơn bản mẫu vài trăm ms; không cắt thì hai sóng âm lệch nhau ngay từ đầu.
 */
export function trimSilence(samples: ArrayLike<number>, ratio = 0.1): number[] {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
  if (peak === 0) return [];
  const threshold = peak * ratio;
  let first = 0;
  while (first < samples.length && Math.abs(samples[first]) < threshold) first++;
  let last = samples.length - 1;
  while (last > first && Math.abs(samples[last]) < threshold) last--;
  return Array.prototype.slice.call(samples, first, last + 1) as number[];
}
