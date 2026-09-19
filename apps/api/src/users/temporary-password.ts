import { randomInt } from 'node:crypto';

// Bỏ các ký tự dễ nhầm khi đọc/chép tay: 0/O, 1/l/I.
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWER = 'abcdefghijkmnpqrstuvwxyz';
const DIGIT = '23456789';
const ALL = UPPER + LOWER + DIGIT;

const pick = (chars: string) => chars[randomInt(chars.length)];

/**
 * Mật khẩu tạm cho tài khoản do admin tạo: ngẫu nhiên bằng CSPRNG (`crypto.randomInt`, KHÔNG dùng `Math.random`),
 * luôn có ít nhất một chữ hoa, một chữ thường và một chữ số. Chỉ được trả về MỘT lần cho admin, không lưu bản rõ.
 */
export function generateTemporaryPassword(length = 12): string {
  const chars = [pick(UPPER), pick(LOWER), pick(DIGIT)];
  while (chars.length < length) chars.push(pick(ALL));
  // Xáo trộn (Fisher–Yates) để ba ký tự bắt buộc không luôn nằm ở đầu.
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}
