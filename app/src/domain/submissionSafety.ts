import { ccc } from "@ckb-ccc/ccc";

export type SubmissionState = "ready" | "submitting" | "submitted" | "confirmed" | "uncertain";

export type ConfirmationOutcome =
  | { kind: "confirmed"; blockNumber: string }
  | { kind: "pending" }
  | { kind: "unavailable"; error: unknown };

export function canStartSubmission(state: SubmissionState, busy: boolean): boolean {
  return state === "ready" && !busy;
}

export function transactionHashesMatch(expected: string, actual: string): boolean {
  return expected.toLowerCase() === actual.toLowerCase();
}

export function classifySubmissionFailure(sendStarted: boolean): "not-submitted" | "uncertain" {
  return sendStarted ? "uncertain" : "not-submitted";
}

/** What the node says about a transaction hash, as returned by getTransaction. */
export interface TransactionLookup {
  status: string;
  reason?: string | null;
}

export type SendFailureResolution =
  | { kind: "submitted"; status: string }
  | { kind: "not-submitted"; reason: string }
  | { kind: "unknown"; reason: string };

const ACCEPTED_STATUSES = new Set(["pending", "proposed", "committed"]);

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * True when the error is the node's own JSON-RPC answer refusing the
 * transaction (verification failure, unknown or dead input, fee rules), as
 * opposed to a transport failure where the request may or may not have arrived.
 * A duplicate means the node already has the transaction, so it is not a refusal.
 */
export function isNodeRefusal(error: unknown): boolean {
  return (
    error instanceof ccc.ErrorClientBase &&
    !(error instanceof ccc.ErrorClientDuplicatedTransaction) &&
    !(error instanceof ccc.ErrorClientWaitTransactionTimeout)
  );
}

/**
 * Decide what happened after sendTransaction threw (F-011).
 *
 * 1. Ask the node for the expected hash. Pending, proposed or committed means
 *    the transaction was submitted, whatever the send error said.
 * 2. Otherwise, a clear refusal from the node (or a rejected status) means it
 *    was not submitted; the caller may rebuild.
 * 3. Anything else (transport error, or the lookup itself failed) is unknown.
 *    An unknown outcome must never be retried automatically.
 */
export async function resolveSendFailure(
  sendError: unknown,
  lookup: () => Promise<TransactionLookup | null | undefined>,
): Promise<SendFailureResolution> {
  if (sendError instanceof ccc.ErrorClientDuplicatedTransaction) {
    return { kind: "submitted", status: "pending" };
  }

  let found: TransactionLookup | null | undefined;
  try {
    found = await lookup();
  } catch (lookupError) {
    if (isNodeRefusal(sendError)) {
      return { kind: "not-submitted", reason: errorText(sendError) };
    }
    return {
      kind: "unknown",
      reason: "Send failed (" + errorText(sendError) + ") and the status check failed (" + errorText(lookupError) + ").",
    };
  }

  if (found && ACCEPTED_STATUSES.has(found.status)) {
    return { kind: "submitted", status: found.status };
  }
  if (found?.status === "rejected") {
    return { kind: "not-submitted", reason: found.reason ? String(found.reason) : errorText(sendError) };
  }
  if (isNodeRefusal(sendError)) {
    return { kind: "not-submitted", reason: errorText(sendError) };
  }
  return {
    kind: "unknown",
    reason: "Send failed (" + errorText(sendError) + ") and the node does not report the transaction yet.",
  };
}

export async function findFirstUnavailableInput<T>(
  inputs: readonly T[],
  isLive: (input: T) => Promise<boolean>,
): Promise<T | null> {
  for (const input of inputs) {
    if (!(await isLive(input))) {
      return input;
    }
  }
  return null;
}

export async function observeTransactionConfirmation(
  wait: () => Promise<{ blockNumber?: unknown } | null | undefined>,
): Promise<ConfirmationOutcome> {
  try {
    const transaction = await wait();
    if (transaction?.blockNumber != null) {
      return { kind: "confirmed", blockNumber: String(transaction.blockNumber) };
    }
    return { kind: "pending" };
  } catch (error) {
    return { kind: "unavailable", error };
  }
}