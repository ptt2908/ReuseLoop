#!/usr/bin/env node
// Recover the canonical CP11.1 Registry/State binaries from CKB Testnet.
//
// The deployed code cells (hash_type data1) are the source of truth for the
// bytes the live Registry/State cells execute. This script downloads the cell
// data of the canonical deployment transaction, verifies SHA-256 against the
// values pinned in app/src/domain/deploymentPreview.ts, and writes:
//   <outDir>/registry
//   <outDir>/state
//   <outDir>/SHA256SUMS   (sha256sum -c compatible)
//
// Usage (from the ReuseLoop repository root, Node 18+):
//   node scripts/recover-cp11-artifacts.mjs [outDir]
// Default outDir: artifacts/cp11
// Optional: CKB_RPC_URL=https://... to use another Testnet RPC endpoint.
//
// Read-only: this script never signs or sends a transaction.

import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const RPC_URL = process.env.CKB_RPC_URL ?? "https://testnet.ckb.dev/rpc";

// Canonical deployment used as cell_dep by Genesis, registration and lifecycle txs.
const DEPLOYMENT_TX =
  "0xeffd3bffa01e3c24ce114633be043fa3103549de542414877da21e119120a40c";

const ARTIFACTS = [
  {
    name: "registry",
    index: 0,
    sha256: "C45C0EDE3B95BF4A447FEC1AC18E7756175755D7F832AB964503E0EE19BC5A88",
  },
  {
    name: "state",
    index: 1,
    sha256: "376A80EE27C79ACC762AB1D828F17AA15499F41B05C2C07067F4429032418A03",
  },
];

async function rpc(method, params) {
  const response = await fetch(RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id: 1, jsonrpc: "2.0", method, params }),
  });
  if (!response.ok) {
    throw new Error(`RPC HTTP ${response.status} from ${RPC_URL}`);
  }
  const body = await response.json();
  if (body.error) {
    throw new Error(`RPC error: ${JSON.stringify(body.error)}`);
  }
  return body.result;
}

async function main() {
  const outDir = path.resolve(process.argv[2] ?? "artifacts/cp11");

  const result = await rpc("get_transaction", [DEPLOYMENT_TX]);
  if (!result || !result.transaction) {
    throw new Error(`Transaction ${DEPLOYMENT_TX} not found via ${RPC_URL}`);
  }
  if (result.tx_status?.status !== "committed") {
    throw new Error(
      `Transaction is not committed (status: ${result.tx_status?.status})`,
    );
  }

  const verified = [];
  for (const artifact of ARTIFACTS) {
    const dataHex = result.transaction.outputs_data[artifact.index];
    if (typeof dataHex !== "string" || !dataHex.startsWith("0x")) {
      throw new Error(`Output ${artifact.index} has no cell data`);
    }
    const bytes = Buffer.from(dataHex.slice(2), "hex");
    const sha256 = createHash("sha256").update(bytes).digest("hex").toUpperCase();
    if (sha256 !== artifact.sha256) {
      throw new Error(
        `${artifact.name}: SHA-256 mismatch. Expected ${artifact.sha256}, got ${sha256}. Nothing was written.`,
      );
    }
    verified.push({ ...artifact, bytes });
  }

  await mkdir(outDir, { recursive: true });
  const sums = [];
  for (const artifact of verified) {
    await writeFile(path.join(outDir, artifact.name), artifact.bytes);
    sums.push(`${artifact.sha256.toLowerCase()}  ${artifact.name}`);
    console.log(
      `OK  ${artifact.name}  ${artifact.bytes.length} bytes  sha256=${artifact.sha256}`,
    );
  }
  await writeFile(path.join(outDir, "SHA256SUMS"), sums.join("\n") + "\n");
  console.log(`Source: ${DEPLOYMENT_TX} via ${RPC_URL}`);
  console.log(`Written to: ${outDir}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
