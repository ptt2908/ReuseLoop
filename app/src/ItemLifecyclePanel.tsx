import { useState } from "react";
import { ccc } from "@ckb-ccc/ccc";
import type { VerifiedContractBinary } from "./domain/deploymentPreview";
import type { WalletSession } from "./domain/wallet";
import { buildLifecyclePreview, type LifecyclePreview } from "./domain/lifecyclePreview";
import {
  canStartSubmission,
  classifySubmissionFailure,
  findFirstUnavailableInput,
  observeTransactionConfirmation,
  resolveSendFailure,
  transactionHashesMatch,
  type SubmissionState,
} from "./domain/submissionSafety";
import {
  browserStorage,
  clearPendingTransaction,
  loadPendingTransaction,
  savePendingTransaction,
  type PendingLifecycleTransaction,
} from "./domain/pendingTransaction";

const EXPLORER_TX_URL = "https://testnet.explorer.nervos.org/transaction/";

interface ItemLifecyclePanelProps {
  wallet: WalletSession | null;
  otherSigningBusy: boolean;
  onBusyChange: (busy: boolean) => void;
  registryArtifact: VerifiedContractBinary | null;
  stateArtifact: VerifiedContractBinary | null;
  ensureArtifacts: () => Promise<{
    registry: VerifiedContractBinary;
    state: VerifiedContractBinary;
  }>;
}



function formatCkb(shannons: string): string {
  const value = BigInt(shannons);
  const whole = value / 100_000_000n;
  const fraction = (value % 100_000_000n).toString().padStart(8, "0");
  return whole.toString() + "." + fraction;
}

export default function ItemLifecyclePanel({
  wallet,
  otherSigningBusy,
  onBusyChange,
  registryArtifact,
  stateArtifact,
  ensureArtifacts,
}: ItemLifecyclePanelProps) {
  const [itemId, setItemId] = useState(() =>
    new URLSearchParams(window.location.search).get("item") ?? "",
  );
  const [preview, setPreview] = useState<LifecyclePreview | null>(null);
  const [signedTransaction, setSignedTransaction] = useState<ccc.Transaction | null>(null);
  const [buildBusy, setBuildBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [submissionState, setSubmissionState] = useState<SubmissionState>("ready");
  const [submittedHash, setSubmittedHash] = useState("");
  // A lifecycle transaction handed to the node in this or an earlier session
  // and not yet confirmed (F-012). Read once from localStorage on mount.
  const [pending, setPending] = useState<PendingLifecycleTransaction | null>(() =>
    loadPendingTransaction(browserStorage()),
  );
  const [pendingBusy, setPendingBusy] = useState(false);
  const [pendingStatus, setPendingStatus] = useState("");

  function forgetPending(hash: string) {
    clearPendingTransaction(browserStorage(), hash);
    setPending(null);
  }

  const resetKey = [
    wallet?.address ?? "",
    registryArtifact?.codeHash ?? "",
    stateArtifact?.codeHash ?? "",
  ].join("|");
  const [lastResetKey, setLastResetKey] = useState(resetKey);
  if (lastResetKey !== resetKey) {
    setLastResetKey(resetKey);
    setPreview(null);
    setSignedTransaction(null);
    setStatus("");
    setError("");
    setSubmissionState("ready");
    setSubmittedHash("");
  }

  async function buildPreview() {
    if (
      pending ||
      buildBusy ||
      busy ||
      otherSigningBusy ||
      submissionState === "submitting" ||
      submissionState === "submitted" ||
      submissionState === "uncertain" ||
      (signedTransaction && submissionState !== "confirmed")
    ) {
      return;
    }
    if (!wallet) {
      setError("Connect the administrator JoyID wallet before preparing a lifecycle transaction.");
      return;
    }

    setBuildBusy(true);
    setPreview(null);
    setSignedTransaction(null);
    setError("");
    setSubmittedHash("");
    setSubmissionState("ready");
    setStatus("Reading the current live State and Registry cells, then preparing the next lifecycle transaction...");
    let clientOwner: ReturnType<typeof ccc.ClientPublicTestnet.open> | undefined;

    try {
      let artifacts = registryArtifact && stateArtifact
        ? { registry: registryArtifact, state: stateArtifact }
        : null;
      if (!artifacts) {
        setStatus("Loading the verified CP11.1 contract code from CKB Testnet...");
        artifacts = await ensureArtifacts();
        setStatus("Reading the current live State and Registry cells, then preparing the next lifecycle transaction...");
      }
      clientOwner = ccc.ClientPublicTestnet.open();
      const nextPreview = await buildLifecyclePreview(
        clientOwner.value,
        wallet.address,
        itemId,
        artifacts.registry,
        artifacts.state,
      );
      setPreview(nextPreview);
      const url = new URL(window.location.href);
      url.searchParams.set("item", nextPreview.itemId);
      window.history.replaceState(null, "", url.toString());
      setStatus("Lifecycle preview is ready. It has not been signed or submitted.");
    } catch (err) {
      setStatus("Could not build the lifecycle preview.");
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (clientOwner) {
        try {
          await clientOwner.dispose();
        } catch {
          // Cleanup errors do not change the preview result.
        }
      }
      setBuildBusy(false);
    }
  }

  async function signPreview() {
    if (!wallet || !preview || busy || buildBusy || otherSigningBusy || signedTransaction) {
      return;
    }
    if (wallet.address !== preview.ownerAddress) {
      setError("The connected wallet differs from this preview owner. Rebuild before signing.");
      return;
    }

    setBusy(true);
    onBusyChange(true);
    setError("");
    setStatus("Review the lifecycle signing request in JoyID...");
    try {
      const expectedHash = preview.transaction.hash();
      const signed = await wallet.signTransaction(preview.transaction);
      if (signed.hash().toLowerCase() !== expectedHash.toLowerCase()) {
        throw new Error("JoyID changed the reviewed lifecycle transaction fields. Rebuild and review a fresh preview.");
      }
      if (!signed.witnesses.some((witness) => String(witness).toLowerCase() !== "0x")) {
        throw new Error("JoyID returned no signature witness for this lifecycle transaction.");
      }
      setSignedTransaction(signed);
      setStatus("The signature is local. The lifecycle transaction has not been submitted.");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setStatus("Lifecycle signing failed.");
    } finally {
      setBusy(false);
      onBusyChange(false);
    }
  }

  function validateSignedTransaction(): string | null {
    if (!wallet || !preview || !signedTransaction) {
      return "Build and sign a lifecycle preview first.";
    }
    if (wallet.address !== preview.ownerAddress) {
      return "The connected wallet differs from this lifecycle preview owner.";
    }
    if (!transactionHashesMatch(signedTransaction.hash(), preview.transaction.hash())) {
      return "The signed transaction no longer matches the reviewed preview.";
    }
    if (!signedTransaction.witnesses.some((witness) => String(witness).toLowerCase() !== "0x")) {
      return "The signed lifecycle transaction has no signature witness.";
    }
    return null;
  }

  async function submitSignedTransaction() {
    if (!canStartSubmission(submissionState, busy) || !preview || !signedTransaction) {
      return;
    }
    const validationError = validateSignedTransaction();
    if (validationError) {
      setError(validationError);
      return;
    }

    const expectedHash = preview.transaction.hash();
    const confirmed = window.confirm(
      [
        "Submit this signed lifecycle transaction to CKB Testnet?",
        "The transaction consumes the current State cell and funding inputs. Once accepted, it cannot be canceled.",
        "",
        "Action: " + preview.action,
        "Item ID: " + preview.itemId,
        "Status: " + preview.fromStatus + " → " + preview.toStatus,
        "State input: " + preview.stateCellOutPoint,
        "Registry dependency: " + preview.registryCellOutPoint,
        ...preview.feeInputs.map((input) => "Funding input: " + input.outPoint + " · " + formatCkb(input.capacity) + " CKB"),
        "Estimated fee: " + formatCkb(preview.estimatedFee) + " CKB at " + preview.feeRate + " shannons/KB",
        "Actual fee: " + formatCkb(preview.actualFee) + " CKB",
        "Change: " + formatCkb(preview.change) + " CKB",
        "Transaction hash: " + expectedHash,
        "",
        "If the result is uncertain, check the hash with a Testnet explorer before any retry.",
      ].join("\n"),
    );
    if (!confirmed) {
      setStatus("Submission cancelled. The signed transaction remains local.");
      return;
    }

    setBusy(true);
    onBusyChange(true);
    setError("");
    setStatus("Checking lifecycle inputs before submission...");
    setSubmissionState("submitting");
    let clientOwner: ReturnType<typeof ccc.ClientPublicTestnet.open> | undefined;
    let sendStarted = false;

    try {
      clientOwner = ccc.ClientPublicTestnet.open();
      const unavailableInput = await findFirstUnavailableInput(
        signedTransaction.inputs,
        async (input) => Boolean(await clientOwner!.value.getCellLive(input.previousOutput, true)),
      );
      if (unavailableInput) {
        setSignedTransaction(null);
        setSubmissionState("ready");
        setStatus("A transaction input is no longer live. Nothing was submitted; the local signature was cleared. Rebuild and review the preview.");
        setError("At least one input was consumed or is not available from the Testnet indexer.");
        return;
      }

      const record: PendingLifecycleTransaction = {
        version: 1,
        expectedHash: expectedHash.toLowerCase(),
        signedTransactionJson: ccc.stringify(signedTransaction),
        itemId: preview.itemId,
        action: preview.action,
        fromStatus: preview.fromStatus,
        toStatus: preview.toStatus,
        createdAt: new Date().toISOString(),
      };
      const saved = savePendingTransaction(browserStorage(), record);
      setPending(record);
      setStatus(
        saved
          ? "Submitting the signed lifecycle transaction to CKB Testnet..."
          : "Submitting the signed lifecycle transaction to CKB Testnet... (this browser did not allow saving a local record; keep this tab open until confirmation)",
      );
      sendStarted = true;
      const returnedHash = String(await clientOwner.value.sendTransaction(signedTransaction));
      if (!transactionHashesMatch(expectedHash, returnedHash)) {
        setSubmissionState("uncertain");
        setStatus("Submission outcome uncertain: RPC returned a different transaction hash. Check both hashes before any retry.");
        setError("Expected " + expectedHash + " but the RPC returned " + returnedHash + ".");
        return;
      }

      setSubmittedHash(returnedHash);
      setSubmissionState("submitted");
      setStatus("Lifecycle transaction submitted. Waiting for block confirmation; do not submit it again.");
      const confirmation = await observeTransactionConfirmation(() =>
        clientOwner!.value.waitTransaction(returnedHash, 0, 120_000, 2_000),
      );
      if (confirmation.kind === "confirmed") {
        forgetPending(returnedHash);
        setSubmissionState("confirmed");
        setStatus(
          preview.action + " confirmed on CKB Testnet in block " +
            confirmation.blockNumber +
            ". Transaction hash: " +
            returnedHash,
        );
      } else if (confirmation.kind === "pending") {
        setStatus("Submitted, but block confirmation is not available yet. Check the transaction hash before taking further action.");
      } else {
        setStatus("Submitted, but block confirmation could not be checked yet. Check the transaction hash; do not resubmit.");
      }
    } catch (err) {
      if (classifySubmissionFailure(sendStarted) === "uncertain" && clientOwner) {
        // F-011: ask the node about the expected hash before calling it uncertain.
        setStatus("The send call failed. Asking CKB Testnet whether it received the transaction...");
        const client = clientOwner.value;
        const resolution = await resolveSendFailure(err, async () => {
          const response = await client.getTransaction(expectedHash);
          return response ? { status: String(response.status), reason: response.reason } : undefined;
        });
        if (resolution.kind === "submitted") {
          setSubmittedHash(expectedHash);
          setSubmissionState("submitted");
          setStatus(
            "The send call reported an error, but CKB Testnet has the transaction (" + resolution.status +
              "). Waiting for block confirmation; do not submit it again.",
          );
          setError(err instanceof Error ? err.message : String(err));
        } else if (resolution.kind === "not-submitted") {
          forgetPending(expectedHash);
          setSignedTransaction(null);
          setSubmissionState("ready");
          setStatus("CKB Testnet refused the transaction, so nothing was submitted. The local signature was cleared; rebuild and review the preview.");
          setError(resolution.reason);
        } else {
          setSubmissionState("uncertain");
          setStatus(
            "Submission outcome unknown. Do not resubmit. The expected hash is saved in this browser; check it with a Testnet explorer or with \"Check status\" below.",
          );
          setError(resolution.reason);
        }
      } else {
        setSubmissionState("ready");
        setStatus("Could not preflight or open the Testnet client. The transaction was not submitted.");
        setError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      if (clientOwner) {
        try {
          await clientOwner.dispose();
        } catch {
          // Cleanup errors do not change the submission result.
        }
      }
      setBusy(false);
      onBusyChange(false);
    }
  }

  async function checkConfirmation() {
    if (submissionState !== "submitted" || !submittedHash || busy) {
      return;
    }
    setBusy(true);
    onBusyChange(true);
    setError("");
    setStatus("Checking the lifecycle transaction block confirmation...");
    let clientOwner: ReturnType<typeof ccc.ClientPublicTestnet.open> | undefined;
    try {
      clientOwner = ccc.ClientPublicTestnet.open();
      const confirmation = await observeTransactionConfirmation(() =>
        clientOwner!.value.waitTransaction(submittedHash, 0, 120_000, 2_000),
      );
      if (confirmation.kind === "confirmed") {
        forgetPending(submittedHash);
        setSubmissionState("confirmed");
        setStatus(
          preview?.action + " confirmed on CKB Testnet in block " +
            confirmation.blockNumber +
            ". Transaction hash: " +
            submittedHash,
        );
      } else if (confirmation.kind === "pending") {
        setStatus("Block confirmation is not available yet. Do not resubmit.");
      } else {
        setStatus("Block confirmation could not be checked. Do not resubmit; check the transaction hash with a Testnet explorer.");
        setError(confirmation.error instanceof Error ? confirmation.error.message : String(confirmation.error));
      }
    } catch (err) {
      setStatus("Block confirmation could not be checked. Do not resubmit; check the transaction hash with a Testnet explorer.");
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (clientOwner) {
        try {
          await clientOwner.dispose();
        } catch {
          // Cleanup errors do not change the confirmation result.
        }
      }
      setBusy(false);
      onBusyChange(false);
    }
  }

  async function checkPendingStatus() {
    if (!pending || pendingBusy) {
      return;
    }
    const record = pending;
    const isCurrent = Boolean(preview && preview.transaction.hash().toLowerCase() === record.expectedHash);
    setPendingBusy(true);
    setPendingStatus("Asking CKB Testnet about " + record.expectedHash + "...");
    let clientOwner: ReturnType<typeof ccc.ClientPublicTestnet.open> | undefined;
    try {
      clientOwner = ccc.ClientPublicTestnet.open();
      const response = await clientOwner.value.getTransaction(record.expectedHash);
      const txStatus = response ? String(response.status) : "unknown";
      if (txStatus === "committed") {
        forgetPending(record.expectedHash);
        setPendingStatus("");
        if (isCurrent) {
          setSubmittedHash(record.expectedHash);
          setSubmissionState("confirmed");
        }
        setStatus(
          record.action + " (" + record.itemId + ") is confirmed in block " +
            String(response?.blockNumber ?? "?") +
            ". Look up the item to see its current state.",
        );
      } else if (txStatus === "pending" || txStatus === "proposed") {
        if (isCurrent) {
          setSubmittedHash(record.expectedHash);
          setSubmissionState("submitted");
        }
        setPendingStatus("The node has the transaction (" + txStatus + ") but it is not in a block yet. Do not resubmit; check again later.");
      } else if (txStatus === "rejected") {
        setPendingStatus(
          "The node rejected this transaction" + (response?.reason ? ": " + response.reason : "") +
            ". It will not be committed; you can discard the local record and build a new preview.",
        );
      } else {
        setPendingStatus(
          "The node does not report this transaction. It may never have arrived, or this node has not seen it yet. Check the hash with a Testnet explorer before discarding the record.",
        );
      }
    } catch (err) {
      setPendingStatus("The status check failed: " + (err instanceof Error ? err.message : String(err)) + ". Nothing was changed; try again.");
    } finally {
      if (clientOwner) {
        try {
          await clientOwner.dispose();
        } catch {
          // Cleanup errors do not change the status check.
        }
      }
      setPendingBusy(false);
    }
  }

  function discardPending() {
    if (!pending || pendingBusy) {
      return;
    }
    const confirmed = window.confirm(
      [
        "Discard the local record of this lifecycle transaction?",
        "",
        "Hash: " + pending.expectedHash,
        "",
        "This only removes the record from this browser. If the transaction reached the node it can still be committed, so check the hash with a Testnet explorer first.",
      ].join("\n"),
    );
    if (!confirmed) {
      return;
    }
    if (preview && preview.transaction.hash().toLowerCase() === pending.expectedHash) {
      setSignedTransaction(null);
      setSubmittedHash("");
      setSubmissionState("ready");
    }
    forgetPending(pending.expectedHash);
    setPendingStatus("");
    setStatus("Local record discarded. Look up the item before preparing another transaction.");
  }

  function clearLocalSignature() {
    if (submissionState !== "ready" || busy) return;
    setSignedTransaction(null);
    setStatus("Local signature cleared. The reviewed preview is unchanged.");
    setError("");
  }

  const canBuild = Boolean(
    !pending &&
    wallet &&
    itemId.trim() &&
    !buildBusy &&
    !busy &&
    !otherSigningBusy &&
    (submissionState === "ready" || submissionState === "confirmed") &&
    (!signedTransaction || submissionState === "confirmed"),
  );
  const canSign = Boolean(
    wallet &&
    preview &&
    !buildBusy &&
    !busy &&
    !otherSigningBusy &&
    !signedTransaction &&
    wallet.address === preview.ownerAddress,
  );
  const canSubmit = Boolean(
    preview &&
    signedTransaction &&
    canStartSubmission(submissionState, busy) &&
    !busy &&
    wallet?.address === preview.ownerAddress,
  );

  return (
    <section style={{ border: "1px solid #888", borderRadius: 8, padding: 16, margin: "24px 0" }}>
      <h2>CP11.7 — Borrow and Return Lifecycle</h2>
      <p>
        Prepare the next allowed transition from the live State cell. Each transition has a separate review, JoyID signing, and Testnet submission step.
      </p>
      <label htmlFor="lifecycle-item-id"><strong>Item ID</strong></label>
      <p>
        <input
          id="lifecycle-item-id"
          value={itemId}
          onChange={(event) => {
            setItemId(event.target.value);
            setPreview(null);
            setSignedTransaction(null);
            setSubmissionState("ready");
            setSubmittedHash("");
            setStatus("");
            setError("");
          }}
          disabled={
            buildBusy ||
            busy ||
            (Boolean(signedTransaction) && submissionState !== "confirmed") ||
            submissionState === "submitted" ||
            submissionState === "uncertain"
          }
          placeholder="0x + 64 hexadecimal characters"
          style={{ width: "min(100%, 620px)" }}
        />
      </p>
      <p>
        <button type="button" onClick={buildPreview} disabled={!canBuild}>
          {buildBusy
            ? "Reading live cells..."
            : submissionState === "confirmed"
              ? "Load current state and build next step"
              : "Build lifecycle preview"}
        </button>
      </p>
      {pending &&
        (submissionState === "uncertain" ||
          !(preview && preview.transaction.hash().toLowerCase() === pending.expectedHash)) && (
        <section
          aria-label="Pending lifecycle transaction"
          style={{ border: "1px solid #c80", borderRadius: 8, padding: 12, margin: "12px 0" }}
        >
          <h3>Lifecycle transaction not yet confirmed</h3>
          <p>
            {pending.action} for item <code style={{ overflowWrap: "anywhere" }}>{pending.itemId}</code>{" "}
            ({pending.fromStatus} → {pending.toStatus}) was handed to the node at {pending.createdAt} and has not been
            confirmed in this browser (the record survives a reload). Do not submit it again. New previews are blocked until it is resolved.
          </p>
          <p>
            Hash:{" "}
            <a href={EXPLORER_TX_URL + pending.expectedHash} target="_blank" rel="noreferrer">
              <code style={{ overflowWrap: "anywhere" }}>{pending.expectedHash}</code>
            </a>
          </p>
          <p>
            <button type="button" onClick={checkPendingStatus} disabled={pendingBusy}>
              {pendingBusy ? "Checking..." : "Check status"}
            </button>{" "}
            <button type="button" onClick={discardPending} disabled={pendingBusy}>
              Discard local record
            </button>
          </p>
          {pendingStatus && <p role="status">{pendingStatus}</p>}
          <details>
            <summary>Signed transaction JSON</summary>
            <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", maxHeight: 300, overflow: "auto", fontSize: 12 }}>
              {pending.signedTransactionJson}
            </pre>
          </details>
        </section>
      )}
      {!wallet && <p>Connect the administrator JoyID wallet to prepare lifecycle transactions.</p>}
      {wallet && (!registryArtifact || !stateArtifact) && (
        <p>The verified CP11.1 contract code is loaded from CKB Testnet when you build the first preview.</p>
      )}
      {status && <p role="status">{status}</p>}
      {error && (
        <pre role="alert" style={{ whiteSpace: "pre-wrap", color: "crimson", overflowWrap: "anywhere" }}>
          {error}
        </pre>
      )}
      {preview && (
        <section style={{ border: "1px solid #aaa", borderRadius: 8, padding: 16, marginTop: 16 }}>
          <h3>{preview.action}: {preview.fromStatus} → {preview.toStatus}</h3>
          <p><strong>Network:</strong> CKB Testnet</p>
          <p><strong>Owner:</strong></p>
          <code style={{ overflowWrap: "anywhere" }}>{preview.ownerAddress}</code>
          <p style={{ marginTop: 8 }}><strong>Item ID:</strong></p>
          <code style={{ overflowWrap: "anywhere" }}>{preview.itemId}</code>
          <p style={{ marginTop: 8 }}><strong>Registry ID:</strong></p>
          <code style={{ overflowWrap: "anywhere" }}>{preview.registryId}</code>
          <p><strong>State input:</strong></p>
          <code style={{ overflowWrap: "anywhere" }}>{preview.stateCellOutPoint}</code>
          <p>State capacity preserved: {formatCkb(preview.stateCapacity)} CKB</p>
          <p><strong>Registry dependency:</strong></p>
          <code style={{ overflowWrap: "anywhere" }}>{preview.registryCellOutPoint}</code>
          <p><strong>State code dependency:</strong></p>
          <code style={{ overflowWrap: "anywhere" }}>{preview.stateCodeOutPoint}</code>
          <p><strong>Funding inputs:</strong> {preview.feeInputs.length}</p>
          {preview.feeInputs.map((input) => (
            <div key={input.outPoint}>
              <code style={{ overflowWrap: "anywhere" }}>{input.outPoint}</code>
              {" · "}{formatCkb(input.capacity)} CKB
            </div>
          ))}
          <p style={{ marginTop: 8 }}>
            Estimated fee: {formatCkb(preview.estimatedFee)} CKB at {preview.feeRate} shannons/KB
          </p>
          <p>Actual fee: {formatCkb(preview.actualFee)} CKB</p>
          <p>Change: {formatCkb(preview.change)} CKB</p>
          <p><strong>Unsigned transaction hash:</strong></p>
          <code style={{ overflowWrap: "anywhere" }}>{preview.transaction.hash()}</code>
          <details style={{ marginTop: 12 }}>
            <summary>Raw unsigned lifecycle transaction JSON</summary>
            <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", maxHeight: 420, overflow: "auto", fontSize: 12 }}>
              {JSON.stringify(JSON.parse(ccc.stringify(preview.transaction)), null, 2)}
            </pre>
          </details>
          <p style={{ marginTop: 12 }}>
            Review the Item ID, transition, live inputs, fee, and change before signing.
          </p>
          <button type="button" onClick={signPreview} disabled={!canSign}>
            {busy && submissionState === "ready" ? "Waiting for JoyID..." : "Sign lifecycle preview in JoyID"}
          </button>
          {signedTransaction && (
            <section style={{ border: "1px solid #aaa", borderRadius: 8, padding: 12, marginTop: 12 }}>
              <h4>Signed locally — not submitted</h4>
              <p>Raw transaction hash: <code style={{ overflowWrap: "anywhere" }}>{signedTransaction.hash()}</code></p>
              <p>Full transaction hash including witnesses: <code style={{ overflowWrap: "anywhere" }}>{signedTransaction.hashFull()}</code></p>
              <p>Witnesses: {signedTransaction.witnesses.length}; signature present.</p>
              <button type="button" onClick={clearLocalSignature} disabled={submissionState !== "ready" || busy}>
                Clear local signature
              </button>
            </section>
          )}
          <p>
            <button type="button" onClick={submitSignedTransaction} disabled={!canSubmit}>
              {submissionState === "confirmed"
                ? "Lifecycle transition confirmed"
                : submissionState === "submitted"
                  ? "Submitted; do not resubmit"
                  : submissionState === "uncertain"
                    ? "Outcome uncertain; check hash before retrying"
                    : busy
                      ? "Submitting or checking confirmation..."
                      : "Submit signed lifecycle transaction to Testnet"}
            </button>
          </p>
          {submissionState === "submitted" && !busy && (
            <button type="button" onClick={checkConfirmation}>Check block confirmation</button>
          )}
          {submittedHash && (
            <p>RPC transaction hash: <code style={{ overflowWrap: "anywhere" }}>{submittedHash}</code></p>
          )}
        </section>
      )}
    </section>
  );
}