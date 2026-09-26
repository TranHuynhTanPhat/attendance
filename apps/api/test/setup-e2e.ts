import { webcrypto } from 'crypto';

// Jest chạy trong sandbox vm nên không thấy `globalThis.crypto` của Node; @nestjs/typeorm cần nó (randomUUID).
if (!(globalThis as { crypto?: unknown }).crypto) {
  Object.defineProperty(globalThis, 'crypto', { value: webcrypto });
}
