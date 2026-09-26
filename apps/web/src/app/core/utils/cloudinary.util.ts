/**
 * URL ảnh Cloudinary đã tối ưu: chèn `f_auto,q_auto,w_<width>` ngay sau `/upload/` (định dạng + chất lượng tự chọn,
 * thu nhỏ theo bề ngang hiển thị). URL không phải Cloudinary (hoặc đã có biến đổi) được trả về nguyên vẹn.
 */
export function cloudinaryImage(url: string, width: number): string {
  const marker = '/image/upload/';
  const at = url.indexOf(marker);
  if (!url.startsWith('https://res.cloudinary.com/') || at === -1) return url;
  const rest = url.slice(at + marker.length);
  // Đã có tham số biến đổi (vd `w_200,c_fill/…`) thì giữ nguyên, không chồng thêm.
  if (/^[a-z]{1,3}_[^/]+\//.test(rest)) return url;
  return `${url.slice(0, at + marker.length)}f_auto,q_auto,w_${Math.round(width)}/${rest}`;
}
