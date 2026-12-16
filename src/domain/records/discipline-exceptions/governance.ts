import type { AttributedNativeException, Finding, GovernedRun } from "../../finding/governance.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import type { TouchedSet } from "../../repository/touched-set.ts";
import type { ClauseAddress } from "../../rule-set/clause-address-types.ts";
import {
  type ClauseIndex,
  createGroupedClauseIndex,
  readClauseEntry,
} from "../../rule-set/clause-address.ts";
import type { EngineId } from "../../rule-set/identifier-types.ts";
import type { NativeException } from "../../runner/runner-result-types.ts";
import { createDebtPairs, readDebtPair } from "./debt-pair.ts";
import type { ExceptionRecord } from "./exception-record.ts";

export type ExemptedFinding = {
  readonly finding: Finding;
  readonly by: readonly ExceptionRecord[];
};

export type DoublyHeld = {
  readonly clause: ClauseAddress;
  readonly file: RepoPath;
  readonly mechanism: EngineId;
};

export type GovernanceRequest = {
  readonly findings: readonly Finding[];
  readonly records: readonly ExceptionRecord[];
  readonly touched: TouchedSet;
  readonly runs: readonly GovernedRun[];
};

export type GovernanceResult = {
  readonly findings: readonly Finding[];
  readonly exempted: readonly ExemptedFinding[];
  readonly stale: readonly ExceptionRecord[];
  readonly forfeited: readonly ExceptionRecord[];
  readonly doublyHeld: readonly DoublyHeld[];
  readonly unrecorded: readonly AttributedNativeException[];
};

type Reach = "clause" | "file";

type RecordsByClause = ClauseIndex<readonly ExceptionRecord[]>;

const readCoveringRecords = (request: {
  readonly records: RecordsByClause;
  readonly clause: ClauseAddress;
  readonly file: RepoPath;
  readonly reaches: readonly Reach[];
}): readonly ExceptionRecord[] =>
  (readClauseEntry({ index: request.records, clause: request.clause }) ?? []).filter((record) =>
    record.kind === "clause-wide-carve-out"
      ? request.reaches.includes("clause")
      : request.reaches.includes("file") && record.file === request.file,
  );

const nativeReaches = (request: { readonly exception: NativeException }): readonly Reach[] => {
  switch (request.exception.kind) {
    case "command-line-option":
      return [];
    case "inline-disable":
      return ["file"];
    case "ignore":
    case "config-override":
    case "suppression-entry":
    case "inline-rule-config":
      return ["clause", "file"];
  }
};

const readNativeCoveringRecords = (request: {
  readonly run: GovernedRun;
  readonly records: RecordsByClause;
  readonly exception: NativeException;
}): readonly ExceptionRecord[] => {
  const { exception } = request;
  return exception.kind === "command-line-option" ||
    !request.run.coverableKinds.includes(exception.kind)
    ? []
    : readCoveringRecords({
        records: request.records,
        clause: exception.clause,
        file: exception.file,
        reaches: nativeReaches({ exception }),
      });
};

const mapTouchedSetToForfeitedRecords = (request: {
  readonly records: readonly ExceptionRecord[];
  readonly touched: TouchedSet;
}): readonly ExceptionRecord[] => {
  if (!("paths" in request.touched)) {
    return [];
  }
  const touchedPaths = request.touched.paths;
  return request.records.filter(
    (record) => record.kind === "file-carve-out" && touchedPaths.has(record.file),
  );
};

const doublyHeldPairs = (request: {
  readonly inForce: readonly ExceptionRecord[];
}): readonly DoublyHeld[] => {
  const carved = createDebtPairs({
    pairs: request.inForce.flatMap((record) => (record.kind === "file-carve-out" ? [record] : [])),
  });
  return request.inForce.flatMap((record) =>
    record.kind === "authorised-location" &&
    readDebtPair({ pairs: carved, pair: record }) !== undefined
      ? [{ clause: record.clause, file: record.file, mechanism: record.mechanism }]
      : [],
  );
};

const unrecordedInRun = (request: {
  readonly run: GovernedRun;
  readonly records: readonly ExceptionRecord[];
}): readonly AttributedNativeException[] => {
  const records = createGroupedClauseIndex({
    members: request.records.filter((record) => record.mechanism === request.run.mechanism),
  });
  return request.run.nativeExceptions.flatMap((exception) =>
    readNativeCoveringRecords({ run: request.run, records, exception }).length > 0
      ? []
      : [{ ...exception, mechanism: request.run.mechanism }],
  );
};

const unrecordedExceptions = (request: {
  readonly runs: readonly GovernedRun[];
  readonly records: readonly ExceptionRecord[];
}): readonly AttributedNativeException[] =>
  request.runs.flatMap((run) => unrecordedInRun({ run, records: request.records }));

const exemptingRecords = (request: {
  readonly inForce: readonly ExceptionRecord[];
  readonly doublyHeld: readonly DoublyHeld[];
}): readonly ExceptionRecord[] => {
  const held = createDebtPairs({ pairs: request.doublyHeld });
  return request.inForce.filter(
    (record) =>
      record.kind === "clause-wide-carve-out" ||
      readDebtPair({ pairs: held, pair: record }) === undefined,
  );
};

const judgedFinding = (request: {
  readonly finding: Finding;
  readonly exempting: RecordsByClause;
}): ExemptedFinding => ({
  finding: request.finding,
  by: readCoveringRecords({
    records: request.exempting,
    clause: request.finding.clause,
    file: request.finding.file,
    reaches: ["clause", "file"],
  }),
});

const recordsHoldingNative = (request: {
  readonly runs: readonly GovernedRun[];
  readonly exempting: readonly ExceptionRecord[];
}): readonly ExceptionRecord[] =>
  request.runs.flatMap((run) => {
    const records = createGroupedClauseIndex({
      members: request.exempting.filter((record) => record.mechanism === run.mechanism),
    });
    return run.nativeExceptions.flatMap((exception) =>
      readNativeCoveringRecords({ run, records, exception }),
    );
  });

const governedFindings = (request: {
  readonly judged: readonly ExemptedFinding[];
  readonly exempting: readonly ExceptionRecord[];
  readonly runs: readonly GovernedRun[];
}): Pick<GovernanceResult, "findings" | "exempted" | "stale"> => {
  const credited = new Set([
    ...request.judged.flatMap((entry) => entry.by),
    ...recordsHoldingNative({ runs: request.runs, exempting: request.exempting }),
  ]);
  return {
    findings: request.judged.flatMap((entry) => (entry.by.length === 0 ? [entry.finding] : [])),
    exempted: request.judged.filter((entry) => entry.by.length > 0),
    stale: request.exempting.filter((record) => !credited.has(record)),
  };
};

export const applyGovernance = (request: GovernanceRequest): GovernanceResult => {
  const forfeited = mapTouchedSetToForfeitedRecords({
    records: request.records,
    touched: request.touched,
  });
  const inForce = request.records.filter((record) => !forfeited.includes(record));
  const doublyHeld = doublyHeldPairs({ inForce });
  const exempting = exemptingRecords({ inForce, doublyHeld });
  const exemptingByClause = createGroupedClauseIndex({ members: exempting });
  const judged = request.findings.map((finding) =>
    judgedFinding({ finding, exempting: exemptingByClause }),
  );
  return {
    ...governedFindings({ judged, exempting, runs: request.runs }),
    forfeited,
    doublyHeld,
    unrecorded: unrecordedExceptions({ runs: request.runs, records: inForce }),
  };
};
