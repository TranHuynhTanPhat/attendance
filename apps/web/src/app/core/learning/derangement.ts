/**
 * Xáo trộn sao cho KHÔNG phần tử nào ở lại đúng vị trí ban đầu (derangement). Dùng cho bài nối cặp: cột phải không
 * bao giờ có mục nằm ngang hàng với đáp án của nó ở cột trái. Với `n < 2` không thể thoả (một phần tử luôn ở lại) nên
 * trả nguyên bản.
 *
 * Lấy mẫu loại bỏ (xáo Fisher–Yates rồi thử lại nếu còn điểm bất động): đều trên MỌI hoán vị hợp lệ, kỳ vọng ≈ e ≈ 2,7
 * lần thử bất kể n. Giới hạn số lần thử rồi rơi về phép dịch vòng (luôn hợp lệ) để không bao giờ lặp vô hạn.
 */
export function derange<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const n = items.length;
  if (n < 2) return [...items];

  for (let attempt = 0; attempt < 100; attempt++) {
    const out = [...items];
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    if (out.every((item, i) => item !== items[i])) return out;
  }
  const shift = 1 + Math.floor(random() * (n - 1)); // 1…n-1: mọi phần tử đều dịch chỗ
  return items.map((_, i) => items[(i + shift) % n]);
}
