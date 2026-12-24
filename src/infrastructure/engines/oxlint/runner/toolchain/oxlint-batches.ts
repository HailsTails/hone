import {
  measurePosixOxlintArgument,
  measureWindowsOxlintArgument,
  measureWindowsOxlintPrefix,
  readOxlintLaunchPlatform,
} from "./oxlint-command.ts";

const POSIX_ARGUMENT_BUDGET = 256 * 1024;

type BatchBudget = {
  readonly initialCost: number;
  readonly limit: number;
  readonly measureOperand: (fileName: string) => number;
};

export const createBatchBudget = (request: {
  readonly cli: string;
  readonly prefixes: readonly (readonly string[])[];
}): BatchBudget =>
  readOxlintLaunchPlatform() === "win32"
    ? {
        initialCost: Math.max(
          ...request.prefixes.map((prefix) => measureWindowsOxlintPrefix(request.cli, prefix)),
        ),
        limit: 30_000,
        measureOperand: (fileName) => measureWindowsOxlintArgument(fileName) + 1,
      }
    : {
        initialCost: 0,
        limit: POSIX_ARGUMENT_BUDGET,
        measureOperand: (fileName) => measurePosixOxlintArgument(fileName),
      };

type OxlintBatch<Source> = { readonly offset: number; readonly sources: Source[] };

export const createOxlintBatches = <Source extends { readonly fileName: string }>(request: {
  readonly sources: readonly Source[];
  readonly budget: BatchBudget;
}) => {
  const { budget } = request;
  const batches: OxlintBatch<Source>[] = [];
  let batch: OxlintBatch<Source> | undefined;
  let cost = budget.initialCost;
  request.sources.forEach((source, offset) => {
    const operandCost = budget.measureOperand(source.fileName);
    if (batch === undefined || cost + operandCost > budget.limit) {
      batch = { offset, sources: [] };
      batches.push(batch);
      cost = budget.initialCost;
    }
    batch.sources.push(source);
    cost += operandCost;
  });
  return batches;
};
