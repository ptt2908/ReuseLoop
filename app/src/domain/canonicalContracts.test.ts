import { describe, expect, it } from "vitest";
import { ccc } from "@ckb-ccc/ccc";
import {
  CANONICAL_CODE_HASHES,
  CANONICAL_CODE_OUT_POINTS,
  CANONICAL_DEPLOYMENT_TX_HASH,
  findExistingCodeCells,
  loadCanonicalContractBinary,
  selectCanonicalCodeCell,
} from "./canonicalContracts";
import { EXPECTED_BINARY_SHA256, verifyContractBytes } from "./contractBinary";

const DUPLICATE_TX =
  "0xdc8890aa1b904b3037095825e02982e7dc4a5aae25fbbc06cc348945f6aced9c";
const ABC_SHA256 = "BA7816BF8F01CFEA414140DE5DAE2223B00361A396177A9CB410FF61F20015AD";

function fakeCell(txHash: string, index: number, data: string, typed: boolean): ccc.Cell {
  return {
    outPoint: { txHash, index: BigInt(index) },
    cellOutput: {
      type: typed
        ? { codeHash: "0x" + "11".repeat(32), hashType: "type", args: "0x" }
        : undefined,
    },
    outputData: data,
  } as unknown as ccc.Cell;
}

function clientReturning(cell: unknown): ccc.Client {
  return { getCellLive: async () => cell } as unknown as ccc.Client;
}

describe("canonical CP11.1 deployment constants", () => {
  it("points both contracts at the canonical deployment transaction", () => {
    expect(CANONICAL_CODE_OUT_POINTS.registry).toBe(CANONICAL_DEPLOYMENT_TX_HASH + ":0");
    expect(CANONICAL_CODE_OUT_POINTS.state).toBe(CANONICAL_DEPLOYMENT_TX_HASH + ":1");
    expect(CANONICAL_CODE_HASHES.registry).not.toBe(CANONICAL_CODE_HASHES.state);
    expect(CANONICAL_CODE_HASHES.registry).toMatch(/^0x[0-9a-f]{64}$/);
    expect(CANONICAL_CODE_HASHES.state).toMatch(/^0x[0-9a-f]{64}$/);
  });

  it("keeps the pinned SHA-256 values unchanged", () => {
    expect(EXPECTED_BINARY_SHA256.registry).toBe(
      "C45C0EDE3B95BF4A447FEC1AC18E7756175755D7F832AB964503E0EE19BC5A88",
    );
    expect(EXPECTED_BINARY_SHA256.state).toBe(
      "376A80EE27C79ACC762AB1D828F17AA15499F41B05C2C07067F4429032418A03",
    );
  });
});

describe("selectCanonicalCodeCell", () => {
  const text = (value: string) => value;

  it("rejects when no live code cell matches", () => {
    expect(() => selectCanonicalCodeCell("state", [], text)).toThrow(/No live state code cell/);
  });

  it("uses the only match as before", () => {
    expect(selectCanonicalCodeCell("state", [DUPLICATE_TX + ":1"], text)).toBe(DUPLICATE_TX + ":1");
  });

  it("prefers the canonical out-point when duplicates are live", () => {
    const canonical = CANONICAL_CODE_OUT_POINTS.state.toUpperCase().replace("0X", "0x");
    expect(
      selectCanonicalCodeCell("state", [DUPLICATE_TX + ":1", canonical], text),
    ).toBe(canonical);
    expect(
      selectCanonicalCodeCell("registry", [CANONICAL_CODE_OUT_POINTS.registry, DUPLICATE_TX + ":0"], text),
    ).toBe(CANONICAL_CODE_OUT_POINTS.registry);
  });

  it("rejects duplicates that do not include the canonical out-point", () => {
    expect(() =>
      selectCanonicalCodeCell("registry", [DUPLICATE_TX + ":0", "0x" + "22".repeat(32) + ":0"], text),
    ).toThrow(/none is the canonical deployment/);
  });

  it("does not treat the canonical State out-point as a Registry match", () => {
    expect(() =>
      selectCanonicalCodeCell("registry", [CANONICAL_CODE_OUT_POINTS.state, DUPLICATE_TX + ":0"], text),
    ).toThrow(/none is the canonical deployment/);
  });
});

describe("findExistingCodeCells", () => {
  it("returns typed cells whose data hash matches a deployed code hash", () => {
    const codeHash = ccc.hashCkb("0x616263");
    const cells = [
      fakeCell(CANONICAL_DEPLOYMENT_TX_HASH, 0, "0x616263", true),
      fakeCell(DUPLICATE_TX, 2, "0x", false),
      fakeCell(DUPLICATE_TX, 3, "0x616263", false),
      fakeCell(DUPLICATE_TX, 4, "0x78797a", true),
    ];
    expect(findExistingCodeCells(cells, [codeHash.toUpperCase().replace("0X", "0x")])).toEqual([
      CANONICAL_DEPLOYMENT_TX_HASH + ":0",
    ]);
  });

  it("returns nothing when the code is not deployed", () => {
    expect(findExistingCodeCells([fakeCell(DUPLICATE_TX, 0, "0x78797a", true)], [ccc.hashCkb("0x616263")]))
      .toEqual([]);
  });
});

describe("verifyContractBytes", () => {
  it("accepts bytes that match the expected SHA-256 and derives the data1 code hash", async () => {
    const verified = await verifyContractBytes(
      new Uint8Array([0x61, 0x62, 0x63]),
      "registry",
      "Testnet example:0",
      ABC_SHA256,
    );
    expect(verified).toMatchObject({
      kind: "registry",
      fileName: "Testnet example:0",
      byteLength: 3,
      sha256: ABC_SHA256,
      data: "0x616263",
      codeHash: ccc.hashCkb("0x616263"),
    });
  });

  it("rejects bytes that do not match the pinned CP11.1 artifact", async () => {
    await expect(
      verifyContractBytes(new Uint8Array([0x61, 0x62, 0x63]), "state", "x"),
    ).rejects.toThrow(/does not match the verified CP11 artifact/);
  });

  it("rejects empty data", async () => {
    await expect(verifyContractBytes(new Uint8Array(), "state", "x")).rejects.toThrow(/is empty/);
  });
});

describe("loadCanonicalContractBinary", () => {
  it("fails clearly when the canonical code cell is not live", async () => {
    await expect(loadCanonicalContractBinary(clientReturning(undefined), "registry"))
      .rejects.toThrow(/canonical registry code cell .* is not live/);
  });

  it("refuses on-chain data that does not match the pinned SHA-256", async () => {
    await expect(
      loadCanonicalContractBinary(clientReturning({ outputData: "0x616263" }), "state"),
    ).rejects.toThrow(/does not match the verified CP11 artifact/);
  });
});
