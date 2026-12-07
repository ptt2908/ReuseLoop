import { describe, expect, it, vi } from "vitest";
import { ccc } from "@ckb-ccc/ccc";
import { lookupItemByOwnerLock, type ItemLookupClient } from "./itemLookup";
import { encodeRegistryData, encodeRegistryScriptArgs } from "./registryCodec";
import { encodeStateScriptArgs } from "./stateCodec";
import { encodeStateCellData } from "./stateDataCodec";
import type { VerifiedContractBinary } from "./contractBinary";
import type { ItemStatus } from "./itemState";

const REGISTRY_CODE_HASH = "0x" + "aa".repeat(32);
const STATE_CODE_HASH = "0x" + "bb".repeat(32);
const REGISTRY_ID = "0x" + "cc".repeat(32);
const ITEM_1 = "0x" + "01".repeat(32);
const ITEM_2 = "0x" + "02".repeat(32);
const UNREGISTERED_ITEM = "0x" + "03".repeat(32);

type SearchKey = Parameters<ccc.Client["findCells"]>[0];

const ownerLock = ccc.Script.from({
  codeHash: "0x" + "11".repeat(32),
  hashType: "type",
  args: "0x" + "22".repeat(20),
});

function artifact(kind: "registry" | "state", codeHash: string): VerifiedContractBinary {
  return { kind, fileName: kind, byteLength: 1, sha256: "", codeHash, data: "0x" };
}
const registryArtifact = artifact("registry", REGISTRY_CODE_HASH);
const stateArtifact = artifact("state", STATE_CODE_HASH);

const registryType = ccc.Script.from({
  codeHash: REGISTRY_CODE_HASH,
  hashType: "data1",
  args: encodeRegistryScriptArgs({
    registryId: REGISTRY_ID,
    adminLockHash: ownerLock.hash(),
    stateCodeHash: STATE_CODE_HASH,
    stateHashType: 0x02,
  }),
});

function stateTypeFor(itemId: string): ccc.Script {
  return ccc.Script.from({
    codeHash: STATE_CODE_HASH,
    hashType: "data1",
    args: encodeStateScriptArgs({
      itemId,
      trustedRegistryTypeHash: registryType.hash(),
      adminLockHash: ownerLock.hash(),
    }),
  });
}

function cell(txByte: string, type: ccc.Script, data: string): ccc.Cell {
  return ccc.Cell.from({
    outPoint: { txHash: "0x" + txByte.repeat(32), index: 0 },
    cellOutput: { capacity: 30_000_000_000n, lock: ownerLock, type },
    outputData: data,
  });
}

const registryCell = cell(
  "a1",
  registryType,
  encodeRegistryData({ registryId: REGISTRY_ID, itemIds: [ITEM_1, ITEM_2] }),
);

function stateCell(txByte: string, itemId: string, status: ItemStatus): ccc.Cell {
  return cell(txByte, stateTypeFor(itemId), encodeStateCellData({ itemId, status }));
}

/**
 * A fake indexer that answers only Type Script queries. Lock-based scans are
 * not implemented, so a lookup that falls back to scanning the wallet fails.
 */
function fakeClient(options: {
  registryCells?: ccc.Cell[];
  stateCells?: ccc.Cell[];
  dead?: ccc.Cell[];
}) {
  const registryCells = options.registryCells ?? [registryCell];
  const stateCells = options.stateCells ?? [];
  const dead = options.dead ?? [];
  const keys: SearchKey[] = [];

  const findCells = vi.fn(async function* (key: SearchKey) {
    keys.push(key);
    const script = ccc.Script.from(key.script);
    if (key.scriptType !== "type") {
      throw new Error("lookup must not scan the wallet by lock");
    }
    if (script.codeHash === REGISTRY_CODE_HASH && key.scriptSearchMode === "prefix") {
      yield* registryCells;
      return;
    }
    if (script.codeHash === STATE_CODE_HASH && key.scriptSearchMode === "exact") {
      yield* stateCells.filter((c) => c.cellOutput.type?.eq(script));
      return;
    }
    throw new Error("unexpected search key");
  });
  const getCellLive = vi.fn(async (outPoint: ccc.OutPointLike) => {
    const wanted = ccc.OutPoint.from(outPoint);
    if (dead.some((c) => c.outPoint.eq(wanted))) return undefined;
    return [...registryCells, ...stateCells].find((c) => c.outPoint.eq(wanted));
  });

  return {
    client: { findCells, getCellLive } as unknown as ItemLookupClient,
    keys,
    findCells,
  };
}

describe("item lookup by Type Script (F-010)", () => {
  it("finds the item with one Registry query and one exact State query", async () => {
    const { client, keys } = fakeClient({
      stateCells: [stateCell("b1", ITEM_1, "AVAILABLE"), stateCell("b2", ITEM_2, "BORROWED")],
    });

    const result = await lookupItemByOwnerLock(client, ownerLock, ITEM_2, registryArtifact, stateArtifact);

    expect(result.status).toBe("BORROWED");
    expect(result.itemId).toBe(ITEM_2);
    expect(result.registryItemCount).toBe(2);
    expect(result.registryTypeScriptHash).toBe(registryType.hash());
    expect(result.stateType.eq(stateTypeFor(ITEM_2))).toBe(true);

    expect(keys).toHaveLength(2);
    expect(keys[0]).toMatchObject({ scriptType: "type", scriptSearchMode: "prefix" });
    expect(ccc.Script.from(keys[0].filter!.script!).eq(ownerLock)).toBe(true);
    expect(keys[1]).toMatchObject({ scriptType: "type", scriptSearchMode: "exact" });
    expect(ccc.Script.from(keys[1].script).args).toBe(stateTypeFor(ITEM_2).args);
  });

  it("accepts an item ID without the 0x prefix and in upper case", async () => {
    const { client } = fakeClient({ stateCells: [stateCell("b1", ITEM_1, "RETURNED")] });

    const result = await lookupItemByOwnerLock(
      client,
      ownerLock,
      ITEM_1.slice(2).toUpperCase(),
      registryArtifact,
      stateArtifact,
    );

    expect(result.status).toBe("RETURNED");
  });

  it("rejects an item that is not in the live Registry before querying State cells", async () => {
    const { client, keys } = fakeClient({ stateCells: [] });

    await expect(
      lookupItemByOwnerLock(client, ownerLock, UNREGISTERED_ITEM, registryArtifact, stateArtifact),
    ).rejects.toThrow("not registered");
    expect(keys).toHaveLength(1);
  });

  it("reports a registered item whose State cell is missing", async () => {
    const { client } = fakeClient({ stateCells: [] });

    await expect(
      lookupItemByOwnerLock(client, ownerLock, ITEM_1, registryArtifact, stateArtifact),
    ).rejects.toThrow("no live State cell");
  });

  it("refuses to choose between two live State cells for one item", async () => {
    const { client } = fakeClient({
      stateCells: [stateCell("b1", ITEM_1, "AVAILABLE"), stateCell("b3", ITEM_1, "BORROWED")],
    });

    await expect(
      lookupItemByOwnerLock(client, ownerLock, ITEM_1, registryArtifact, stateArtifact),
    ).rejects.toThrow("Multiple live State cells");
  });

  it("ignores indexed Registry cells that are no longer live", async () => {
    const { client } = fakeClient({ dead: [registryCell] });

    await expect(
      lookupItemByOwnerLock(client, ownerLock, ITEM_1, registryArtifact, stateArtifact),
    ).rejects.toThrow("No live Registry cell");
  });

  it("refuses to look up without verified Registry and State binaries", async () => {
    const { client, findCells } = fakeClient({});

    await expect(
      lookupItemByOwnerLock(client, ownerLock, ITEM_1, stateArtifact, registryArtifact),
    ).rejects.toThrow("Verify the Registry and State binaries");
    expect(findCells).not.toHaveBeenCalled();
  });
});
