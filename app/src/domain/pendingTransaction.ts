/**
 * A lifecycle transaction that has been (or is about to be) handed to the node.
 *
 * It is written to localStorage before sendTransaction, so the expected hash
 * and the signed transaction survive a reload or a closed tab (F-012). It is
 * removed only when the transaction is confirmed or the node is known not to
 * have it.
 */
export interface PendingLifecycleTransaction {
  version: 1;
  expectedHash: string;
  /** Signed transaction as ccc.stringify JSON, kept for inspection only. */
  signedTransactionJson: string;
  itemId: string;
  action: string;
  fromStatus: string;
  toStatus: string;
  createdAt: string;
}

export type PendingStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export const PENDING_LIFECYCLE_KEY = "reuseloop.pendingLifecycleTransaction";

const HASH_PATTERN = /^0x[0-9a-f]{64}$/;

/** localStorage, or null where the browser refuses access to it. */
export function browserStorage(): PendingStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function parsePendingTransaction(raw: string | null): PendingLifecycleTransaction | null {
  if (!raw) {
    return null;
  }
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const record = value as Record<string, unknown>;
  const text = ["expectedHash", "signedTransactionJson", "itemId", "action", "fromStatus", "toStatus", "createdAt"];
  if (record.version !== 1 || text.some((field) => typeof record[field] !== "string")) {
    return null;
  }
  const expectedHash = String(record.expectedHash).toLowerCase();
  if (!HASH_PATTERN.test(expectedHash)) {
    return null;
  }
  return {
    version: 1,
    expectedHash,
    signedTransactionJson: String(record.signedTransactionJson),
    itemId: String(record.itemId),
    action: String(record.action),
    fromStatus: String(record.fromStatus),
    toStatus: String(record.toStatus),
    createdAt: String(record.createdAt),
  };
}

export function loadPendingTransaction(storage: PendingStorage | null): PendingLifecycleTransaction | null {
  if (!storage) {
    return null;
  }
  try {
    return parsePendingTransaction(storage.getItem(PENDING_LIFECYCLE_KEY));
  } catch {
    return null;
  }
}

/** Returns false when the record could not be written (storage blocked or full). */
export function savePendingTransaction(
  storage: PendingStorage | null,
  record: PendingLifecycleTransaction,
): boolean {
  if (!storage) {
    return false;
  }
  try {
    storage.setItem(PENDING_LIFECYCLE_KEY, JSON.stringify(record));
    return true;
  } catch {
    return false;
  }
}

/** Removes the stored record only if it is for this hash. */
export function clearPendingTransaction(storage: PendingStorage | null, expectedHash: string): void {
  if (!storage) {
    return;
  }
  try {
    const current = parsePendingTransaction(storage.getItem(PENDING_LIFECYCLE_KEY));
    if (!current || current.expectedHash === expectedHash.toLowerCase()) {
      storage.removeItem(PENDING_LIFECYCLE_KEY);
    }
  } catch {
    // Storage errors leave the record in place; it can be discarded from the UI.
  }
}
