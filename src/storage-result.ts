export type StorageErrorCode = "storage" | "keychain" | "invalid";

export class StorageError extends Error {
  constructor(public readonly code: StorageErrorCode) {
    super(code);
    this.name = "StorageError";
  }
}

export type StorageResult<T> = { ok: true; value: T } | { ok: false; code: StorageErrorCode };
