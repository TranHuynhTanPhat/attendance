interface DecodedJwtPayload {
  exp?: number;
}

function decodeJwtPayload(token: string): DecodedJwtPayload | null {
  try {
    const payload = token.split('.')[1];
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(base64)) as DecodedJwtPayload;
  } catch {
    return null;
  }
}

/** Token không đọc được hoặc không có `exp` thì coi như còn hạn (backend luôn ký kèm `exp`). */
export function isJwtExpired(token: string): boolean {
  const payload = decodeJwtPayload(token);
  if (!payload?.exp) {
    return false;
  }
  return Date.now() >= payload.exp * 1000;
}
