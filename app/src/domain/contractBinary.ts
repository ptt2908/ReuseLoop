import { ccc } from "@ckb-ccc/ccc";

export type ContractBinaryKind = "registry" | "state";

export const EXPECTED_BINARY_SHA256: Record<ContractBinaryKind, string> = {
  registry: "C45C0EDE3B95BF4A447FEC1AC18E7756175755D7F832AB964503E0EE19BC5A88",
  state: "376A80EE27C79ACC762AB1D828F17AA15499F41B05C2C07067F4429032418A03",
};

export interface VerifiedContractBinary {
  kind: ContractBinaryKind;
  fileName: string;
  byteLength: number;
  sha256: string;
  codeHash: string;
  data: string;
}

function toHex(bytes: Uint8Array): string {
  let result = "0x";
  for (const byte of bytes) {
    result += byte.toString(16).padStart(2, "0");
  }
  return result;
}

/**
 * Verify contract bytes against the pinned CP11.1 SHA-256 and derive the
 * data1 code hash. `label` is shown in the UI (file name or on-chain source).
 */
export async function verifyContractBytes(
  bytes: Uint8Array,
  kind: ContractBinaryKind,
  label: string,
  expectedSha256: string = EXPECTED_BINARY_SHA256[kind],
): Promise<VerifiedContractBinary> {
  if (bytes.length === 0) {
    throw new Error("The selected " + kind + " binary is empty.");
  }

  const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
  const sha256 = Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();

  if (sha256 !== expectedSha256) {
    throw new Error(
      "The selected " + kind + " binary does not match the verified CP11 artifact. " +
      "Expected SHA-256 " + expectedSha256 + " but received " + sha256 + ".",
    );
  }

  const data = toHex(bytes);
  return {
    kind,
    fileName: label,
    byteLength: bytes.length,
    sha256,
    codeHash: ccc.hashCkb(data),
    data,
  };
}

export async function verifyContractBinary(
  file: File,
  kind: ContractBinaryKind,
): Promise<VerifiedContractBinary> {
  if (file.size === 0) {
    throw new Error("The selected " + kind + " binary is empty.");
  }

  return verifyContractBytes(new Uint8Array(await file.arrayBuffer()), kind, file.name);
}
