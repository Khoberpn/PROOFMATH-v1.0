import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';
// @ts-expect-error node:crypto is available in the Vitest Node runtime
import { webcrypto } from 'node:crypto';

if (!globalThis.crypto || !globalThis.crypto.subtle) {
  Object.defineProperty(globalThis, 'crypto', {
    value: webcrypto,
    configurable: true,
  });
}
