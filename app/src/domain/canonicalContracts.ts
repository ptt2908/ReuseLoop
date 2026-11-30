import { ccc } from "@ckb-ccc/ccc";
import {
  verifyContractBytes,
  type ContractBinaryKind,
  type VerifiedContractBinary,
} from "./contractBinary";

/**
 * Canonical CP11.1 deployment on CKB Testnet.
 *
 * Registry Genesis, both item registrations and every lifecycle transaction
 * use these two code cells as cell deps. A later deployment
 * (0xdc8890aa...ced9c, 2026-11-16) holds identical bytes but is not used by
 * any Registry or State transaction; when both are live, the canonical
 * out-points below are preferred.
 */
export const CANONICAL_DEPLOYMENT_TX_HASH =
  "0xeffd3bffa01e3c24ce114633be043fa3103549de542414877da21e119120a40c";

export const CANONICAL_CODE_OUT_POINTS: Record<ContractBinaryKind, string> = {
  registry: CANONICAL_DEPLOYMENT_TX_HASH + ":0",
  state: CANONICAL_DEPLOYMENT_TX_HASH + ":1",
};

/** ckb-blake2b data hashes (hash_type data1) of the CP11.1 binaries. */
export const CANONICAL_CODE_HASHES: Record<ContractBinaryKind, string> = {
  registry: "0x70549b22513313fa9aeeece6f37cb6ef020ae1c88b05233a4bcf0f573c639b88",
  state: "0x4b5d489f90aa32e5698eed7855cd07d9c267c3d2447376ede29c8af235ba2df7",
};

function outPointFromText(value: string): ccc.OutPoint {
  const separator = value.lastIndexOf(":");
  if (separator <= 0) {
    throw new Error("Cell outpoint is malformed.");
  }
  return ccc.OutPoint.from({
    txHash: value.slice(0, separator),
    index: Number(value.slice(separator + 1)),
  });
}

/**
 * Choose the code cell to use as a cell dep among live cells whose data
 * matches the verified binary. One match is used as before; several matches
 * are accepted only when exactly one of them is the canonical deployment.
 */
export function selectCanonicalCodeCell<T>(
  kind: ContractBinaryKind,
  liveMatches: T[],
  outPointOf: (cell: T) => string,
): T {
  if (liveMatches.length === 0) {
    throw new Error(
      "No live " + kind + " code cell matching the verified binary was found for this wallet.",
    );
  }
  if (liveMatches.length === 1) {
    return liveMatches[0];
  }

  const canonical = CANONICAL_CODE_OUT_POINTS[kind].toLowerCase();
  const canonicalMatches = liveMatches.filter(
    (cell) => outPointOf(cell).toLowerCase() === canonical,
  );
  if (canonicalMatches.length === 1) {
    return canonicalMatches[0];
  }

  throw new Error(
    "Multiple live " + kind + " code cells match the verified binary and none is the canonical deployment " +
    CANONICAL_CODE_OUT_POINTS[kind] + ". Resolve the duplicate before building.",
  );
}

/**
 * Return the out-points of typed cells whose data hash equals one of the given
 * code hashes. Used to refuse a second deployment of code that is already live.
 */
export function findExistingCodeCells(
  cells: ccc.Cell[],
  codeHashes: string[],
): string[] {
  const wanted = new Set(codeHashes.map((hash) => hash.toLowerCase()));
  return cells
    .filter((cell) =>
      cell.cellOutput.type != null &&
      wanted.has(ccc.hashCkb(cell.outputData).toLowerCase())
    )
    .map((cell) =>
      String(cell.outPoint.txHash) + ":" + ccc.numFrom(cell.outPoint.index).toString()
    );
}

/**
 * Load a CP11.1 binary from its canonical Testnet code cell. The bytes pass the
 * same SHA-256 check as a selected file, so the result is interchangeable with
 * a file verified in the Admin section.
 */
export async function loadCanonicalContractBinary(
  client: ccc.Client,
  kind: ContractBinaryKind,
): Promise<VerifiedContractBinary> {
  const outPointText = CANONICAL_CODE_OUT_POINTS[kind];
  const cell = await client.getCellLive(outPointFromText(outPointText), true);
  if (!cell) {
    throw new Error(
      "The canonical " + kind + " code cell " + outPointText + " is not live on CKB Testnet.",
    );
  }

  const verified = await verifyContractBytes(
    ccc.bytesFrom(cell.outputData),
    kind,
    "Testnet " + outPointText,
  );
  if (verified.codeHash.toLowerCase() !== CANONICAL_CODE_HASHES[kind]) {
    throw new Error(
      "The canonical " + kind + " code cell has an unexpected data hash " + verified.codeHash + ".",
    );
  }
  return verified;
}

/** Load both CP11.1 binaries from their canonical Testnet code cells. */
export async function loadCanonicalContractBinaries(
  client: ccc.Client,
): Promise<{ registry: VerifiedContractBinary; state: VerifiedContractBinary }> {
  const [registry, state] = await Promise.all([
    loadCanonicalContractBinary(client, "registry"),
    loadCanonicalContractBinary(client, "state"),
  ]);
  return { registry, state };
}
