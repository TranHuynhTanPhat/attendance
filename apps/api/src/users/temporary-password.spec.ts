import { generateTemporaryPassword } from './temporary-password';

describe('generateTemporaryPassword', () => {
  it('dài 12 ký tự mặc định, có ít nhất 1 chữ hoa, 1 chữ thường, 1 chữ số', () => {
    for (let i = 0; i < 200; i++) {
      const p = generateTemporaryPassword();
      expect(p).toHaveLength(12);
      expect(p).toMatch(/[A-Z]/);
      expect(p).toMatch(/[a-z]/);
      expect(p).toMatch(/[0-9]/);
    }
  });

  it('không chứa ký tự dễ nhầm (0 O 1 l I)', () => {
    for (let i = 0; i < 200; i++) {
      expect(generateTemporaryPassword(20)).not.toMatch(/[0O1lI]/);
    }
  });

  it('theo độ dài yêu cầu', () => {
    expect(generateTemporaryPassword(16)).toHaveLength(16);
  });

  it('mỗi lần gọi ra một mật khẩu khác nhau (ngẫu nhiên thật, không lặp)', () => {
    const seen = new Set(
      Array.from({ length: 500 }, () => generateTemporaryPassword()),
    );
    expect(seen.size).toBe(500);
  });
});
