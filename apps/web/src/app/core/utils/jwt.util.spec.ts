import { isJwtExpired } from './jwt.util';

function makeToken(payload: unknown): string {
  const base64url = (obj: unknown) =>
    btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${base64url({ alg: 'HS256' })}.${base64url(payload)}.signature`;
}

describe('isJwtExpired', () => {
  it('trả về false khi exp còn ở tương lai', () => {
    const token = makeToken({ exp: Math.floor(Date.now() / 1000) + 3600 });
    expect(isJwtExpired(token)).toBe(false);
  });

  it('trả về true khi exp đã ở quá khứ', () => {
    const token = makeToken({ exp: Math.floor(Date.now() / 1000) - 3600 });
    expect(isJwtExpired(token)).toBe(true);
  });

  it('trả về false khi payload không có exp', () => {
    const token = makeToken({ sub: 'user-1' });
    expect(isJwtExpired(token)).toBe(false);
  });

  it('trả về false khi token không decode được (rác/hỏng)', () => {
    expect(isJwtExpired('not-a-real-token')).toBe(false);
  });
});
