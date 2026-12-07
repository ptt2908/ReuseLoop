import { describe, expect, it } from "vitest";
import {
  PENDING_LIFECYCLE_KEY,
  clearPendingTransaction,
  loadPendingTransaction,
  parsePendingTransaction,
  savePendingTransaction,
  type PendingLifecycleTransaction,
  type PendingStorage,
} from "./pendingTransaction";

const HASH = "0x" + "cd".repeat(32);

function record(overrides: Partial<PendingLifecycleTransaction> = {}): PendingLifecycleTransaction {
  return {
    version: 1,
    expectedHash: HASH,
    signedTransactionJson: "{\"version\":\"0x0\"}",
    itemId: "0x" + "01".repeat(32),
    action: "Borrow",
    fromStatus: "AVAILABLE",
    toStatus: "BORROWED",
    createdAt: "2026-12-07T16:00:00.000Z",
    ...overrides,
  };
}

function memoryStorage(): PendingStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

const throwingStorage: PendingStorage = {
  getItem: () => {
    throw new Error("SecurityError");
  },
  setItem: () => {
    throw new Error("QuotaExceededError");
  },
  removeItem: () => {
    throw new Error("SecurityError");
  },
};

describe("pending lifecycle transaction storage (F-012)", () => {
  it("round-trips a record through storage", () => {
    const storage = memoryStorage();
    expect(savePendingTransaction(storage, record())).toBe(true);
    expect(loadPendingTransaction(storage)).toEqual(record());
  });

  it("normalizes the hash to lower case and rejects malformed records", () => {
    expect(parsePendingTransaction(JSON.stringify(record({ expectedHash: HASH.toUpperCase().replace("0X", "0x") })))?.expectedHash).toBe(HASH);
    expect(parsePendingTransaction(null)).toBeNull();
    expect(parsePendingTransaction("not json")).toBeNull();
    expect(parsePendingTransaction(JSON.stringify({ ...record(), version: 2 }))).toBeNull();
    expect(parsePendingTransaction(JSON.stringify(record({ expectedHash: "0x1234" })))).toBeNull();
    expect(parsePendingTransaction(JSON.stringify({ ...record(), action: 7 }))).toBeNull();
  });

  it("clears only the record for the given hash", () => {
    const storage = memoryStorage();
    savePendingTransaction(storage, record());
    clearPendingTransaction(storage, "0x" + "ef".repeat(32));
    expect(storage.data.has(PENDING_LIFECYCLE_KEY)).toBe(true);
    clearPendingTransaction(storage, HASH.toUpperCase().replace("0X", "0x"));
    expect(storage.data.has(PENDING_LIFECYCLE_KEY)).toBe(false);
  });

  it("reports blocked storage instead of throwing", () => {
    expect(savePendingTransaction(throwingStorage, record())).toBe(false);
    expect(loadPendingTransaction(throwingStorage)).toBeNull();
    expect(() => clearPendingTransaction(throwingStorage, HASH)).not.toThrow();
    expect(savePendingTransaction(null, record())).toBe(false);
    expect(loadPendingTransaction(null)).toBeNull();
  });
});
