import '@testing-library/jest-dom/vitest';

// jsdom draws nothing, and so has no animations either.
Object.assign((globalThis as { Element?: { prototype: object } }).Element?.prototype ?? {}, { animate: () => ({ cancel: () => undefined }) });
