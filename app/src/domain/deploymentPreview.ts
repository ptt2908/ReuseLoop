import { ccc } from "@ckb-ccc/ccc";
import type {
  ContractBinaryKind,
  VerifiedContractBinary,
} from "./contractBinary";
import {
  CANONICAL_CODE_OUT_POINTS,
  findExistingCodeCells,
} from "./canonicalContracts";

export {
  EXPECTED_BINARY_SHA256,
  verifyContractBinary,
  verifyContractBytes,
} from "./contractBinary";
export type {
  ContractBinaryKind,
  VerifiedContractBinary,
} from "./contractBinary";

export interface DeploymentOutputPreview {
  kind: ContractBinaryKind;
  outputIndex: number;
  typeId: string;
  typeScriptHash: string;
  capacity: string;
  codeHash: string;
  byteLength: number;
  sha256: string;
  fileName: string;
}

export interface DeploymentInputPreview {
  outPoint: string;
  capacity: string;
}

export interface DeploymentPreview {
  transaction: ccc.Transaction;
  ownerAddress: string;
  registry: DeploymentOutputPreview;
  state: DeploymentOutputPreview;
  inputs: DeploymentInputPreview[];
  typeIdCodeHash: string;
  fee: string;
  feeRate: string;
  change: string;
}

const FEE_WITNESS_RESERVE_BYTES = 4096;
const MAX_FUNDING_CELLS = 100;

function formatOutPoint(cell: ccc.Cell): string {
  return String(cell.outPoint.txHash) + ":" +
    ccc.numFrom(cell.outPoint.index).toString();
}

function makeInput(cell: ccc.Cell): ccc.CellInput {
  return ccc.CellInput.from({
    previousOutput: cell.outPoint,
    since: 0n,
  });
}

function makeTransaction(
  inputs: ccc.Cell[],
  cellDeps: ccc.CellDep[],
  registryOutput: ccc.CellOutput,
  registryData: string,
  stateOutput: ccc.CellOutput,
  stateData: string,
  changeLock: ccc.Script,
  changeCapacity: bigint,
): ccc.Transaction {
  return ccc.Transaction.from({
    cellDeps,
    inputs: inputs.map(makeInput),
    outputs: [
      registryOutput,
      stateOutput,
      ccc.CellOutput.from(
        { capacity: changeCapacity, lock: changeLock },
        "0x",
      ),
    ],
    outputsData: [registryData, stateData, "0x"],
    witnesses: inputs.map(() => "0x"),
  });
}

function makeOutputPreview(
  kind: ContractBinaryKind,
  outputIndex: number,
  typeId: string,
  output: ccc.CellOutput,
  artifact: VerifiedContractBinary,
): DeploymentOutputPreview {
  if (!output.type) {
    throw new Error("A deployment output is missing its Type ID script.");
  }

  return {
    kind,
    outputIndex,
    typeId,
    typeScriptHash: output.type.hash(),
    capacity: ccc.numFrom(output.capacity).toString(),
    codeHash: artifact.codeHash,
    byteLength: artifact.byteLength,
    sha256: artifact.sha256,
    fileName: artifact.fileName,
  };
}

export async function buildDeploymentPreview(
  client: ccc.Client,
  ownerAddress: string,
  registry: VerifiedContractBinary,
  state: VerifiedContractBinary,
): Promise<DeploymentPreview> {
  if (registry.kind !== "registry" || state.kind !== "state") {
    throw new Error("Select the verified Registry and State binaries in their matching fields.");
  }

  const address = await ccc.Address.fromString(ownerAddress, client);
  const ownerLock = address.script;
  const typeIdInfo = await client.getKnownScript(ccc.KnownScript.TypeId);
  const typeIdCellDeps = await client.getCellDeps(typeIdInfo.cellDeps);
  const joyIdInfo = await client.getKnownScript(ccc.KnownScript.JoyId);
  if (
    ownerLock.codeHash !== joyIdInfo.codeHash ||
    ownerLock.hashType !== joyIdInfo.hashType
  ) {
    throw new Error("This preview currently supports a connected JoyID Testnet Lock Script only.");
  }
  const joyIdCellDeps = await client.getCellDeps(joyIdInfo.cellDeps);
  const transactionCellDeps = [...typeIdCellDeps, ...joyIdCellDeps];
  const candidates: ccc.Cell[] = [];
  const ownerCells: ccc.Cell[] = [];

  for await (const cell of client.findCellsByLock(
    ownerLock,
    undefined,
    true,
    "desc",
    MAX_FUNDING_CELLS,
  )) {
    ownerCells.push(cell);
    if (!cell.cellOutput.type && String(cell.outputData).toLowerCase() === "0x") {
      candidates.push(cell);
    }
  }

  // Refuse a second deployment of code that is already live (data1 scripts
  // reference code by data hash, so a duplicate only locks more CKB).
  const deployedCodeHashes = [registry.codeHash, state.codeHash];
  const existingCode = findExistingCodeCells(ownerCells, deployedCodeHashes);
  for (const kind of ["registry", "state"] as const) {
    const canonical = CANONICAL_CODE_OUT_POINTS[kind];
    const separator = canonical.lastIndexOf(":");
    const liveCanonical = await client.getCellLive(
      ccc.OutPoint.from({
        txHash: canonical.slice(0, separator),
        index: Number(canonical.slice(separator + 1)),
      }),
      true,
    );
    if (liveCanonical) {
      existingCode.push(...findExistingCodeCells([liveCanonical], deployedCodeHashes));
    }
  }
  if (existingCode.length > 0) {
    throw new Error(
      "These contract binaries are already deployed on CKB Testnet at " +
      [...new Set(existingCode.map((value) => value.toLowerCase()))].join(", ") +
      ". Reuse the existing code cells; another deployment would only duplicate them and lock more CKB.",
    );
  }

  if (candidates.length === 0) {
    throw new Error(
      "No empty, untyped CKB cells were found for this wallet. " +
      "The preview only uses those cells so it does not select token or contract cells.",
    );
  }

  const firstInput = makeInput(candidates[0]);
  const registryTypeId = ccc.hashTypeId(firstInput, 0n);
  const stateTypeId = ccc.hashTypeId(firstInput, 1n);
  const registryType = ccc.Script.from({
    codeHash: typeIdInfo.codeHash,
    hashType: typeIdInfo.hashType,
    args: registryTypeId,
  });
  const stateType = ccc.Script.from({
    codeHash: typeIdInfo.codeHash,
    hashType: typeIdInfo.hashType,
    args: stateTypeId,
  });
  const registryOutput = ccc.CellOutput.from(
    { lock: ownerLock, type: registryType },
    registry.data,
  );
  const stateOutput = ccc.CellOutput.from(
    { lock: ownerLock, type: stateType },
    state.data,
  );
  const registryCapacity = ccc.numFrom(registryOutput.capacity);
  const stateCapacity = ccc.numFrom(stateOutput.capacity);
  const deploymentCapacity = registryCapacity + stateCapacity;
  const changeMinimum = ccc.numFrom(
    ccc.CellOutput.from({ lock: ownerLock }, "0x").capacity,
  );
  const feeRate = ccc.numFrom(await client.getFeeRate());
  let selected: ccc.Cell[] = [];
  let selectedCapacity = 0n;
  let finalTransaction: ccc.Transaction | undefined;
  let estimatedFee = 0n;
  let change = 0n;

  for (const cell of candidates) {
    selected = [...selected, cell];
    selectedCapacity += ccc.numFrom(cell.cellOutput.capacity);

    const probe = makeTransaction(
      selected,
      transactionCellDeps,
      registryOutput,
      registry.data,
      stateOutput,
      state.data,
      ownerLock,
      changeMinimum,
    );
    probe.setWitness(
      0,
      ccc.WitnessArgs.from({
        lock: "0x" + "00".repeat(FEE_WITNESS_RESERVE_BYTES),
      }).toBytes(),
    );
    estimatedFee = ccc.numFrom(probe.estimateFee(feeRate));
    change = selectedCapacity - deploymentCapacity - estimatedFee;

    if (change >= changeMinimum) {
      finalTransaction = makeTransaction(
        selected,
        transactionCellDeps,
        registryOutput,
        registry.data,
        stateOutput,
        state.data,
        ownerLock,
        change,
      );
      break;
    }
  }

  if (!finalTransaction) {
    const requiredCapacity = deploymentCapacity + estimatedFee + changeMinimum;
    throw new Error(
      "The empty CKB cells found for this wallet do not cover this deployment. " +
      "Available: " + selectedCapacity.toString() + " shannons; required: at least " +
      requiredCapacity.toString() + " shannons, including change and the fee estimate.",
    );
  }

  const registryPreview = makeOutputPreview(
    "registry",
    0,
    registryTypeId,
    registryOutput,
    registry,
  );
  const statePreview = makeOutputPreview(
    "state",
    1,
    stateTypeId,
    stateOutput,
    state,
  );

  return {
    transaction: finalTransaction,
    ownerAddress,
    registry: registryPreview,
    state: statePreview,
    inputs: selected.map((cell) => ({
      outPoint: formatOutPoint(cell),
      capacity: ccc.numFrom(cell.cellOutput.capacity).toString(),
    })),
    typeIdCodeHash: typeIdInfo.codeHash,
    fee: estimatedFee.toString(),
    feeRate: feeRate.toString(),
    change: change.toString(),
  };
}