import { describe, expect, it, vi } from "vitest";
import { ccc } from "@ckb-ccc/ccc";
import {
  canStartSubmission,
  classifySubmissionFailure,
  isNodeRefusal,
  resolveSendFailure,
  findFirstUnavailableInput,
  observeTransactionConfirmation,
  transactionHashesMatch,
  type SubmissionState,
} from "./submissionSafety";

describe("submission safety", () => {
  it("allows a transaction only from the ready, idle state", () => {
    const states: SubmissionState[] = [
      "submitting",
      "submitted",
      "confirmed",
      "uncertain",
    ];

    expect(canStartSubmission("ready", false)).toBe(true);
    expect(canStartSubmission("ready", true)).toBe(false);
    for (const state of states) {
      expect(canStartSubmission(state, false)).toBe(false);
      expect(canStartSubmission(state, true)).toBe(false);
    }
  });

  it("compares RPC transaction hashes without case sensitivity", () => {
    expect(transactionHashesMatch("0xABCD", "0xabcd")).toBe(true);
    expect(transactionHashesMatch("0xABCD", "0xabce")).toBe(false);
  });

  it("stops the preflight at the first consumed input", async () => {
    const visited: string[] = [];
    const unavailable = await findFirstUnavailableInput(
      ["live-a", "spent-b", "live-c"],
      async (input) => {
        visited.push(input);
        return input !== "spent-b";
      },
    );

    expect(unavailable).toBe("spent-b");
    expect(visited).toEqual(["live-a", "spent-b"]);
  });

  it("returns no stale input when all inputs are live", async () => {
    await expect(
      findFirstUnavailableInput(["input-a", "input-b"], async () => true),
    ).resolves.toBeNull();
  });

  it("classifies failures before send as not submitted and failures after send as uncertain", () => {
    expect(classifySubmissionFailure(false)).toBe("not-submitted");
    expect(classifySubmissionFailure(true)).toBe("uncertain");
  });
});

describe("transaction confirmation polling", () => {
  it("reports a block-confirmed transaction", async () => {
    await expect(
      observeTransactionConfirmation(async () => ({ blockNumber: 42 })),
    ).resolves.toEqual({ kind: "confirmed", blockNumber: "42" });
  });

  it("keeps a delayed transaction pending when no block is available", async () => {
    await expect(
      observeTransactionConfirmation(async () => null),
    ).resolves.toEqual({ kind: "pending" });
    await expect(
      observeTransactionConfirmation(async () => ({ blockNumber: null })),
    ).resolves.toEqual({ kind: "pending" });
  });

  it("distinguishes an RPC polling failure from a pending transaction", async () => {
    const timeout = new Error("RPC timeout");
    const wait = vi.fn(async () => {
      throw timeout;
    });

    await expect(observeTransactionConfirmation(wait)).resolves.toEqual({
      kind: "unavailable",
      error: timeout,
    });
  });
});

describe("send failure resolution (F-011)", () => {
  const HASH = "0x" + "ab".repeat(32);
  const transportError = new TypeError("Failed to fetch");
  const verificationError = new ccc.ErrorClientBase({
    message: "TransactionFailedToVerify",
    code: -302,
    data: "",
  });
  const deadInputError = new ccc.ErrorClientResolveUnknown(
    { message: "TransactionFailedToResolve: Unknown(OutPoint)", code: -301, data: "" },
    { txHash: HASH, index: 0 },
  );

  it("treats only node answers as refusals", () => {
    expect(isNodeRefusal(verificationError)).toBe(true);
    expect(isNodeRefusal(deadInputError)).toBe(true);
    expect(isNodeRefusal(transportError)).toBe(false);
    expect(
      isNodeRefusal(new ccc.ErrorClientDuplicatedTransaction({ message: "dup", code: -1107, data: "" }, HASH)),
    ).toBe(false);
  });

  it("reports submitted when the node knows the hash, even after a send error", async () => {
    for (const status of ["pending", "proposed", "committed"]) {
      await expect(resolveSendFailure(transportError, async () => ({ status }))).resolves.toEqual({
        kind: "submitted",
        status,
      });
    }
  });

  it("reports submitted for a duplicate without asking again", async () => {
    const lookup = vi.fn(async () => undefined);
    await expect(
      resolveSendFailure(
        new ccc.ErrorClientDuplicatedTransaction({ message: "dup", code: -1107, data: "" }, HASH),
        lookup,
      ),
    ).resolves.toMatchObject({ kind: "submitted" });
    expect(lookup).not.toHaveBeenCalled();
  });

  it("reports not submitted when the node refused and does not have the hash", async () => {
    await expect(resolveSendFailure(deadInputError, async () => undefined)).resolves.toMatchObject({
      kind: "not-submitted",
    });
    await expect(
      resolveSendFailure(verificationError, async () => ({ status: "unknown" })),
    ).resolves.toMatchObject({ kind: "not-submitted" });
  });

  it("reports not submitted when the node lists the hash as rejected", async () => {
    await expect(
      resolveSendFailure(transportError, async () => ({ status: "rejected", reason: "pool rejected" })),
    ).resolves.toEqual({ kind: "not-submitted", reason: "pool rejected" });
  });

  it("keeps the outcome unknown after a transport error the node does not explain", async () => {
    await expect(resolveSendFailure(transportError, async () => undefined)).resolves.toMatchObject({
      kind: "unknown",
    });
    await expect(
      resolveSendFailure(transportError, async () => ({ status: "sent" })),
    ).resolves.toMatchObject({ kind: "unknown" });
  });

  it("keeps the outcome unknown when the status check itself fails", async () => {
    await expect(
      resolveSendFailure(transportError, async () => {
        throw new Error("RPC timeout");
      }),
    ).resolves.toMatchObject({ kind: "unknown" });
  });
});
