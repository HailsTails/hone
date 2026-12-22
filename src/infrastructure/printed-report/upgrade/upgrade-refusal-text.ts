import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { VersionOneReadFailure } from "../../../application/ports/records/version-one-reading.ts";
import type {
  ConfigImportRefusal,
  PairingRefusal,
  PieceFolderSplitFault,
  PlanRefusal,
  TeamConfigRefusal,
  TeamNameMissing,
} from "../../../application/ports/upgrade/plan-refusal.ts";
import type {
  ProofRefusal,
  ProofRefusalBeforeRemoval,
  ProofWriteFailure,
  Unrestored,
} from "../../../application/ports/upgrade/proof-outcome.ts";
import type { ProofRunFailure } from "../../../application/ports/upgrade/proof-runs.ts";
import type { OracleFailure } from "../../../application/ports/upgrade/record-answer-oracle.ts";
import type {
  CommandRunFailure,
  RecordCommandName,
} from "../../../application/ports/upgrade/record-commands.ts";
import type { UpgradeFailure } from "../../../application/ports/upgrade/upgrade-stop.ts";
import type { TeamDefinitionKind } from "../../../application/ports/upgrade/version-one-team-layout.ts";
import { mapCheckNamesToAddressText } from "../../../domain/language-layer/check-address-text.ts";
import type { InvalidRecord } from "../../../domain/records/discipline-exceptions/exception-record.ts";
import type { ClauseNameRefusal } from "../../../domain/records/upgrade/upgrade-refusal.ts";
import { createRunLoadFailure } from "../../../domain/report/run-load-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import { clauseAddressText } from "../../../domain/rule-set/clause-address.ts";
import { TOOL_IDENTITY } from "../../../domain/rule-set/tool-identity.ts";
import type { MisnamedRuleId } from "../../../domain/runner/checks-run-report.ts";
import { SETTINGS_FILE_NAME } from "../../../domain/settings/settings-file.ts";
import { mapRunLoadFailureToLines } from "../load-failures/load-failure-lines.ts";
import { mapLoadFailureToLines } from "../load-failures/load-failure-text.ts";
import { replacementText } from "../misnamed-lines.ts";
import { mapFaultsToText } from "../records/record-fault-fields.ts";
import { unmeasuredLine } from "../run-state-lines.ts";
import {
  FAULT_IN_HONE,
  mapMappingRefusalToLine,
  UPGRADE_ISSUES_URL,
} from "./mapping-refusal-text.ts";
import { mapUnrestoredToRepair } from "./unrestored-repair.ts";

export type UpgradeFailureCode = 1 | 2 | 3;

export type UpgradeFailureOutcome = { readonly code: UpgradeFailureCode; readonly text: string };

export const NOTHING_CHANGED = "Nothing was changed.";

const FIX_EACH_LOAD_FAILURE = "Fix what each load failure below names, then run the upgrade again.";

const FIX_WHAT_IT_NAMES = "Fix what it names, then run the upgrade again.";

const FIX_EACH_LINE_BELOW = "Fix what each line below names, then run the upgrade again.";

const PROJECT_COMMAND = "hone project";

export const VERSION_ONE_PROJECT_MAY_HAVE_CHANGED =
  "version 1's own project may have changed files before it failed; check version control for what it changed.";

const mapUnrestoredToLine = (request: { readonly unrestored: Unrestored }): string => {
  const { written, path, detail } = request.unrestored;
  switch (mapUnrestoredToRepair({ written })) {
    case "delete-file":
      return `  delete ${path} (${detail})`;
    case "delete-folder":
      return `  delete the empty folder ${path} (${detail})`;
    case "restore-file":
      return `  restore ${path} from version control (${detail})`;
  }
};

type AfterVersionOne = { readonly removedByVersionOne: readonly RepoPath[] };

export type RepositoryPlacement = {
  readonly repoRoot: AbsolutePath;
  readonly path: Pick<PathPort, "join">;
};

type Placed = AfterVersionOne & { readonly placement: RepositoryPlacement };

const removedByVersionOneLinesOf = (request: Placed): readonly string[] =>
  request.removedByVersionOne.length === 0
    ? []
    : [
        "version 1's own project removed these files, and the upgrade does not put them back; restore them from version control:",
        ...request.removedByVersionOne.map(
          (file) =>
            `  ${request.placement.path.join({ segments: [request.placement.repoRoot, file] })}`,
        ),
      ];

type RefusalChanges = Placed & { readonly unrestored: readonly Unrestored[] };

const mapRefusalChangesToLines = (request: RefusalChanges): readonly string[] => [
  ...removedByVersionOneLinesOf(request),
  ...(request.unrestored.length === 0
    ? []
    : [
        "These files could not be put back; put them right by hand:",
        ...request.unrestored.map((unrestored) => mapUnrestoredToLine({ unrestored })),
      ]),
];

const folderTextOf = (request: { readonly folder: string }): string =>
  request.folder === "" ? "the repository root" : request.folder;

const folderOf = (request: { readonly file: RepoPath }): string =>
  request.file.slice(0, Math.max(request.file.lastIndexOf("/"), 0));

const mapClauseNameRefusalToLine = (request: { readonly refusal: ClauseNameRefusal }): string => {
  const { refusal } = request;
  switch (refusal.kind) {
    case "clause-without-check":
      return `${clauseAddressText({ address: refusal.clause })} maps to no check`;
    case "check-on-several-clauses":
      return `${refusal.check} maps to more than one selected clause on ${refusal.mechanism}`;
  }
};

type OracleRunRefusal = Extract<
  OracleFailure,
  {
    readonly kind:
      | "version-one-settings-refused"
      | "version-one-names-refused"
      | "version-one-unloaded"
      | "tool-catalogue-missing"
      | "version-one-bindings-unread"
      | "check-without-version-one-clause"
      | "check-without-projected-rule";
  }
>;

export const mapOracleRunRefusalToHeading = (failure: OracleRunRefusal): string => {
  switch (failure.kind) {
    case "version-one-settings-refused":
      return `version 1's own run could not be made, because its selection cannot be moved onto this version's checks. ${FIX_EACH_LINE_BELOW}`;
    case "version-one-names-refused":
      return `version 1's own run could not be made, because its clauses do not each map to one check of this version. ${FIX_EACH_LINE_BELOW}`;
    case "version-one-unloaded":
      return `version 1's own run could not be made. ${FIX_EACH_LOAD_FAILURE}`;
    case "tool-catalogue-missing":
      return `version 1's own run could not be made, because Hone's own catalogue is not among the upgrade's catalogues. ${FAULT_IN_HONE}`;
    case "version-one-bindings-unread":
      return `version 1's own run could not be made, because its check bindings could not be read. ${FIX_EACH_LOAD_FAILURE}`;
    case "check-without-version-one-clause":
      return `version 1's own run could not be made, because ${failure.mechanism} reported ${failure.check} without a selected version 1 clause. ${FAULT_IN_HONE}`;
    case "check-without-projected-rule":
      return `version 1's own run could not be made, because the version 1 projection names no rule for ${failure.check}. ${FAULT_IN_HONE}`;
  }
};

const mapOracleRunRefusalToLines = (failure: OracleRunRefusal): readonly string[] => {
  switch (failure.kind) {
    case "version-one-settings-refused":
      return failure.refusals.map((refusal) => mapMappingRefusalToLine({ refusal }));
    case "version-one-names-refused":
      return failure.refusals.map((refusal) => mapClauseNameRefusalToLine({ refusal }));
    case "version-one-unloaded":
      return mapLoadFailureToLines({ failure: failure.failure });
    case "version-one-bindings-unread":
      return mapRunLoadFailureToLines({
        failure: createRunLoadFailure({ source: failure.failure }),
        upgradeCommand: undefined,
      });
    case "tool-catalogue-missing":
    case "check-without-version-one-clause":
    case "check-without-projected-rule":
      return [];
  }
};

const mapOracleFailureToLines = (request: {
  readonly failure: OracleFailure;
}): readonly string[] => {
  const { failure } = request;
  switch (failure.kind) {
    case "version-one-settings-refused":
    case "version-one-names-refused":
    case "version-one-unloaded":
    case "tool-catalogue-missing":
    case "version-one-bindings-unread":
    case "check-without-version-one-clause":
    case "check-without-projected-rule":
      return [mapOracleRunRefusalToHeading(failure), ...mapOracleRunRefusalToLines(failure)];
    case "finding-not-attributable":
      return [
        `a finding of ${failure.clause} in ${failure.file} names no check of this version. Report it at ${UPGRADE_ISSUES_URL}.`,
      ];
    case "record-doubly-held":
      return [
        `${failure.clause} in ${failure.file} is held by both a file carve-out and an authorised location. Remove one of them first, then run the upgrade again.`,
      ];
    case "projection-not-current":
      return [
        `the version 1 projection ${failure.file} is ${failure.state}. Spread its default export last in the ESLint config that loads for ${folderTextOf({ folder: folderOf({ file: failure.file }) })}, then run the upgrade again.`,
      ];
  }
};

const specifierOf = (request: { readonly projection: string }): string =>
  `./${request.projection.slice(request.projection.lastIndexOf("/") + 1)}`;

const mapConfigRefusalToLine = (request: { readonly refusal: ConfigImportRefusal }): string => {
  const { refusal } = request;
  switch (refusal.kind) {
    case "no-projection-import":
      return `${refusal.file} holds no static default import of ${refusal.projection}. Change its import of it to the form import projection from "${specifierOf({ projection: refusal.projection })}", then run the upgrade again.`;
    case "several-projection-imports":
      return `${refusal.file} imports the version 1 projection ${refusal.count} times. Import it once.`;
    case "projection-named-elsewhere":
      return `${refusal.file} names a version 1 projection outside the imports the upgrade rewrites, or imports one version 1 did not write. Remove the other mention or import, then run the upgrade again.`;
  }
};

const mapPairingRefusalToLine = (request: { readonly refusal: PairingRefusal }): string => {
  const { refusal } = request;
  switch (refusal.kind) {
    case "version-one-projection-unpaired":
      return `the version 1 projection ${refusal.projection} has no projection in this version to take its place, since this version runs no lint config in ${folderTextOf({ folder: refusal.folder })}. Remove it and its import in ${refusal.config}, then run the upgrade again.`;
    case "version-two-projection-unpaired":
      return `this version would project ${refusal.file}, but version 1 has no matching projection in ${folderTextOf({ folder: refusal.folder })}.`;
  }
};

const DEFINITION_LISTINGS: Readonly<Record<TeamDefinitionKind, string>> = {
  principle: "principles",
  rule: "rules",
  case: "cases",
  symptom: "symptoms",
};

const mapTeamNameMissingToLine = (request: { readonly missing: TeamNameMissing }): string => {
  const { missing } = request;
  switch (missing.missing) {
    case "clause":
      return `${clauseAddressText({ address: missing.clause })} has no name in this version: add ${missing.clause.discipline}#${missing.clause.clause} with its check and title under "clauses" in ${missing.namesFile}`;
    case "own-check-name":
      return `${clauseAddressText({ address: missing.clause })} is named ${mapCheckNamesToAddressText(missing.check)}, which is already one of Hone's checks: give it a check name of its own under "clauses" in ${missing.namesFile}`;
    case "definition":
      return `the ${missing.definition.kind} ${missing.definition.name} has no definition: add it under "${DEFINITION_LISTINGS[missing.definition.kind]}" in ${missing.namesFile}`;
  }
};

const mapPieceFolderSplitToLine = (request: {
  readonly folder: RepoPath;
  readonly split: PieceFolderSplitFault;
}): string => {
  const { folder, split } = request;
  switch (split.fault) {
    case "module-shared":
      return `one module, ${folder}/${split.module}, serves ${split.clauses.map((address) => clauseAddressText({ address })).join(", ")}, which this version makes separate checks, and a module moves to one check only. Give each clause a module of its own, then run the upgrade again.`;
    case "specifier-not-literal":
      return `${split.file}:${split.line} names a module with an expression rather than a string, so the upgrade cannot point it at where the files of ${folder} move. Write the path as a string, then run the upgrade again.`;
    case "target-not-moved":
      return `${split.file}:${split.line} imports something in ${folder} that the upgrade does not move: piece.json, which the upgrade replaces, the folder itself, or a file that is not there. So it cannot point the import at where the folder's files move. Fix or remove the import, then run the upgrade again.`;
  }
};

const mapPlanRefusalToLines = (request: { readonly refusal: PlanRefusal }): readonly string[] => {
  const { refusal } = request;
  switch (refusal.kind) {
    case "carve-out-unanswered":
      return [
        `the carve-out for ${refusal.clause} in ${refusal.file} was given no answer. ${FAULT_IN_HONE}`,
      ];
    case "location-unanswered":
      return [
        `the authorised location for ${refusal.clause} in ${refusal.file} was given no answer. ${FAULT_IN_HONE}`,
      ];
    case "projection-failed":
      return [
        `this version's projection could not be made. ${FIX_EACH_LOAD_FAILURE}`,
        ...mapRunLoadFailureToLines({ failure: refusal.failure, upgradeCommand: undefined }),
      ];
    case "projections-unpaired":
      return [mapPairingRefusalToLine({ refusal: refusal.refusal })];
    case "team-config-refused":
      return teamConfigLinesOf({ refusal: refusal.refusal });
    case "slice-left-in-place":
      return refusal.files.map(
        (file) =>
          `the version 1 projection ${file} belongs to no config root and is out of date. Delete it or restore its config root, commit, then run the upgrade again.`,
      );
    case "team-names-missing":
      return [
        "this version's layout needs names and definitions your team has not written, and these are judgements your team makes, so the upgrade does not write them:",
        ...refusal.missing.map((missing) => `  ${mapTeamNameMissingToLine({ missing })}`),
        `Write each in the names file, with the facts docs/extending.md gives each kind, then run the upgrade again.`,
      ];
    case "piece-folder-unsplittable":
      return [mapPieceFolderSplitToLine({ folder: refusal.folder, split: refusal.split })];
    case "imports-unread":
      return [
        `the imports in the piece folder ${refusal.folder} could not be read. ${FIX_EACH_LOAD_FAILURE}`,
        ...mapLoadFailureToLines({ failure: refusal.failure }),
      ];
    case "rule-set-path-unplaceable":
      return [
        `the upgrade would write ${refusal.path}, which is not a path inside the repository. ${FAULT_IN_HONE}`,
      ];
    case "mapping-refused":
      return refusal.refusals.map((each) => mapMappingRefusalToLine({ refusal: each }));
    case "reach-beyond-entries":
      return [
        `this version's records would reach beyond the version 1 entries: ${refusal.records.map(({ symptom, file }) => `${symptom} in ${file}`).join(", ")}.`,
        FAULT_IN_HONE,
      ];
    case "config-import-refused":
      return [mapConfigRefusalToLine({ refusal: refusal.refusal })];
  }
};

const writeLineOf = (request: { readonly failure: ProofWriteFailure }): string => {
  const { failure } = request;
  switch (failure.kind) {
    case "path-already-exists":
      return `${failure.path} already exists. Move it aside, then run the upgrade again.`;
    case "replaced-file-unreadable":
      return `${failure.path} could not be read to be replaced (${failure.detail}). Make it readable, then run the upgrade again.`;
    case "removed-file-unreadable":
      return `${failure.path} could not be read to be removed (${failure.detail}). Make it readable, then run the upgrade again.`;
    case "directory-uncreatable":
      return `${failure.path} could not be created (${failure.detail}). Fix what the detail names, then run the upgrade again.`;
    case "unwritable":
      return `${failure.path} could not be written (${failure.detail}). Fix what the detail names, then run the upgrade again.`;
    case "unremovable":
      return `${failure.path} could not be removed (${failure.detail}). Fix what the detail names, then run the upgrade again.`;
  }
};

const NEW_OR_EDITED_CHAIN = `a new or edited entry's whyChain follows the causal contract (docs/why-chain-contract.md in the ${TOOL_IDENTITY.packageName} package); a chain without rootCheck and readback is accepted only while --base-revision holds its entry unchanged`;

const mapProblemToText = (request: { readonly problem: InvalidRecord["problem"] }): string => {
  const { problem } = request;
  if (problem.kind !== "why-chain-refused") {
    return problem.kind;
  }
  const faults = mapFaultsToText({ faults: problem.faults, rootEvidence: "rootCheck" });
  return problem.judged === "as-stated"
    ? `${problem.kind}. ${faults}`
    : `${problem.kind}. ${NEW_OR_EDITED_CHAIN}. ${faults}`;
};

const mapInvalidRecordsToLines = (request: {
  readonly invalid: readonly InvalidRecord[];
}): readonly string[] =>
  request.invalid.map(
    ({ place, problem }) => `${place.file} entry ${place.index}: ${mapProblemToText({ problem })}`,
  );

const readFailureLinesOf = (request: {
  readonly failure: VersionOneReadFailure;
}): readonly string[] => {
  const { failure } = request;
  switch (failure.kind) {
    case "version-one-unreadable":
      return [
        `version 1's files could not be read. ${FIX_EACH_LOAD_FAILURE}`,
        ...mapLoadFailureToLines({ failure: failure.failure }),
      ];
    case "records-refused":
      return failure.refusal.kind === "invalid-records"
        ? [
            "the version 1 records are invalid; fix them first:",
            ...mapInvalidRecordsToLines({ invalid: failure.refusal.invalid }),
          ]
        : [`a version 1 record in ${failure.refusal.place.file} is not JSON. Fix it first.`];
  }
};

const teamConfigLinesOf = (request: { readonly refusal: TeamConfigRefusal }): readonly string[] => {
  const { refusal } = request;
  switch (refusal.kind) {
    case "no-file-imports-projection":
      return [
        `no file imports ${refusal.projection} with a static default import. Change the ESLint config next to it to import it in the form import projection from "${specifierOf({ projection: refusal.projection })}", then run the upgrade again.`,
      ];
    case "config-candidate-unreadable":
      return [
        `${refusal.file} could not be read (${refusal.detail}). Make it readable, then run the upgrade again.`,
      ];
  }
};

const removalLineOf = (request: {
  readonly failure: Extract<ProofRefusal, { readonly kind: "removal-failed" }>["failure"];
}): string =>
  request.failure.kind === "unremovable"
    ? `${request.failure.path} could not be removed (${request.failure.detail})`
    : `${request.failure.path} is outside ${request.failure.root}`;

type DirectiveBlock<Directive> = {
  readonly directives: readonly Directive[];
  readonly header: string;
  readonly lineOf: (directive: Directive) => string;
  readonly action: string;
};

const blockOfDirectives = <Directive>(request: DirectiveBlock<Directive>): readonly string[] =>
  request.directives.length === 0
    ? []
    : [request.header, ...request.directives.map(request.lineOf), request.action];

const mapDirectivesToLines = (request: {
  readonly directives: readonly MisnamedRuleId[];
}): readonly string[] => [
  ...blockOfDirectives({
    directives: request.directives.flatMap((directive) =>
      directive.kind === "version-1-id" ? [directive] : [],
    ),
    header:
      "these inline directives name a version 1 rule id, which this version names differently:",
    lineOf: ({ file, line, ruleId, replacedBy }) =>
      `  ${file}:${line} ${ruleId}: write ${replacementText({ replacedBy })}`,
    action: "Replace each version 1 id with this version's id shown, then run the upgrade again.",
  }),
  ...blockOfDirectives({
    directives: request.directives.flatMap((directive) =>
      directive.kind === "names-no-check" ? [directive] : [],
    ),
    header: "these inline directives name a hone rule id that this version has no check under:",
    lineOf: ({ file, line, ruleId }) => `  ${file}:${line} ${ruleId}`,
    action:
      "Fix each one to name a check of this version, or remove it, then run the upgrade again.",
  }),
];

const uncoveredLineOf = (request: { readonly clauses: readonly ClauseAddress[] }): string =>
  `version 1 already reports ${request.clauses.map((address) => clauseAddressText({ address })).join(", ")} as uncovered. Select or mark each of them in disciplines.json, then run the upgrade again.`;

const mapCommandRunFailureToLines = (request: {
  readonly command: RecordCommandName;
  readonly failure: CommandRunFailure;
}): readonly string[] => {
  const { command, failure } = request;
  switch (failure.kind) {
    case "run-failed":
      return [
        `the upgrade's ${command} step failed. ${FIX_EACH_LOAD_FAILURE}`,
        ...mapRunLoadFailureToLines({ failure: failure.failure, upgradeCommand: undefined }),
      ];
    case "run-unmeasured":
      return [
        `the upgrade's ${command} step could not judge which carried records answer nothing, because this version left this unmeasured:`,
        ...failure.unmeasured.map(
          (unmeasured) =>
            `  ${unmeasuredLine({ unmeasured, problems: [], projectCommand: PROJECT_COMMAND })}`,
        ),
        FIX_WHAT_IT_NAMES,
      ];
  }
};

type RefusalWithKnownChanges = Exclude<
  ProofRefusalBeforeRemoval,
  { readonly kind: "version-one-project-failed" }
>;

type VersionTwoRefusal = Extract<
  RefusalWithKnownChanges,
  {
    readonly kind:
      | "team-layout-unreadable"
      | "version-two-run-failed"
      | "directives-name-no-check"
      | "record-command-failed"
      | "check-failed";
  }
>;

type VersionOneRunRefusal = Extract<
  RefusalWithKnownChanges,
  {
    readonly kind:
      | "oracle-failed"
      | "plan-refused"
      | "version-one-run-failed"
      | "version-one-uncovered";
  }
>;

type ProofLines = { readonly code: 1 | 3; readonly lines: readonly string[] };

const mapProofRunFailureToLines = (request: {
  readonly failure: ProofRunFailure;
  readonly run: string;
  readonly action: { readonly detail: string; readonly lines: string };
}): readonly string[] => {
  const { failure, run, action } = request;
  switch (failure.kind) {
    case "run-failed":
      return [`${run} failed (${failure.detail}). ${action.detail}`];
    case "load-failed":
      return [
        `${run} failed. ${action.lines}`,
        ...mapLoadFailureToLines({ failure: failure.failure }),
      ];
    case "run-load-failed":
      return [
        `${run} failed. ${action.lines}`,
        ...mapRunLoadFailureToLines({ failure: failure.failure, upgradeCommand: undefined }),
      ];
    case "pass-failed":
      return mapOracleFailureToLines({ failure: failure.failure });
  }
};

const mapVersionOneRunRefusalToLines = (request: {
  readonly failure: VersionOneRunRefusal;
}): readonly string[] => {
  const { failure } = request;
  switch (failure.kind) {
    case "oracle-failed":
      return mapOracleFailureToLines({ failure: failure.failure });
    case "plan-refused":
      return mapPlanRefusalToLines({ refusal: failure.refusal });
    case "version-one-run-failed":
      return mapProofRunFailureToLines({
        failure: failure.failure,
        run: "version 1's run",
        action: { detail: FIX_WHAT_IT_NAMES, lines: FIX_EACH_LOAD_FAILURE },
      });
    case "version-one-uncovered":
      return [uncoveredLineOf({ clauses: failure.clauses })];
  }
};

const mapVersionTwoRefusalToLines = (request: {
  readonly failure: VersionTwoRefusal;
}): readonly string[] => {
  const { failure } = request;
  switch (failure.kind) {
    case "team-layout-unreadable":
      return [
        "the rule set the upgrade wrote from your names file cannot be read. Correct what each load failure below names in the names file, then run the upgrade again.",
        ...mapLoadFailureToLines({ failure: failure.failure }),
      ];
    case "version-two-run-failed":
      return mapProofRunFailureToLines({
        failure: failure.failure,
        run: "this version's run",
        action: { detail: FAULT_IN_HONE, lines: FAULT_IN_HONE },
      });
    case "directives-name-no-check":
      return mapDirectivesToLines({ directives: failure.directives });
    case "record-command-failed":
      return mapCommandRunFailureToLines({ command: failure.command, failure: failure.failure });
    case "check-failed":
      return [
        "this version's check fails on the upgraded repository:",
        ...failure.failing.map((line) => `  ${line}`),
        "Fix what it reports, then run the upgrade again.",
      ];
  }
};

const mapRefusalReasonToLines = (request: {
  readonly failure: RefusalWithKnownChanges;
}): readonly string[] => {
  const { failure } = request;
  switch (failure.kind) {
    case "team-layout-unreadable":
    case "version-two-run-failed":
    case "directives-name-no-check":
    case "record-command-failed":
    case "check-failed":
      return mapVersionTwoRefusalToLines({ failure });
    case "oracle-failed":
    case "plan-refused":
    case "version-one-run-failed":
    case "version-one-uncovered":
      return mapVersionOneRunRefusalToLines({ failure });
    case "unplaceable-path":
      return [`${failure.file} cannot be placed in the repository. ${FAULT_IN_HONE}`];
    case "version-one-imports-unmapped":
      return [
        `the version 1 projection ${failure.file} cannot be moved onto this version's plugins. ${FIX_EACH_LOAD_FAILURE}`,
        ...mapLoadFailureToLines({ failure: failure.failure }),
      ];
    case "dropped-namespace-named":
      return [
        `the upgrade leaves the ${failure.namespace} rules out of ${failure.projection}, because no selected check draws on them, but ${failure.file} still names them. Remove those lines from ${failure.file}, or select a check that draws on the ${failure.namespace} rules in ${SETTINGS_FILE_NAME}, then run the upgrade again.`,
      ];
    case "removal-refused":
      return [
        `the version 1 records file ${failure.failure.path} is outside ${failure.failure.root}. ${FAULT_IN_HONE}`,
      ];
    case "write-refused":
      return [writeLineOf({ failure: failure.failure })];
  }
};

const mapPreRemovalRefusalToLines = (request: {
  readonly failure: ProofRefusalBeforeRemoval;
  readonly placement: RepositoryPlacement;
}): readonly string[] => {
  const { failure, placement } = request;
  const changes = mapRefusalChangesToLines({ ...failure, placement });
  if (failure.kind === "version-one-project-failed") {
    return [
      `version 1's own project failed. ${FIX_EACH_LOAD_FAILURE}`,
      ...mapLoadFailureToLines({ failure: failure.failure }),
      VERSION_ONE_PROJECT_MAY_HAVE_CHANGED,
      ...changes,
    ];
  }
  return [
    ...mapRefusalReasonToLines({ failure }),
    ...(changes.length === 0 ? [NOTHING_CHANGED] : changes),
  ];
};

const mapProofRefusalToLines = (request: {
  readonly failure: ProofRefusal;
  readonly placement: RepositoryPlacement;
}): ProofLines => {
  const { failure } = request;
  return failure.kind === "removal-failed"
    ? {
        code: 3,
        lines: [
          `this version is in place (written: ${failure.written.join(", ")}${failure.replaced.length === 0 ? "" : `; replaced: ${failure.replaced.join(", ")}`}), but ${removalLineOf({ failure: failure.failure })}.`,
          "Delete these version 1 files by hand, then commit:",
          ...failure.remaining.map((remaining) => `  ${remaining}`),
        ],
      }
    : { code: 1, lines: mapPreRemovalRefusalToLines({ failure, placement: request.placement }) };
};

export const upgradeFailureOutcomeOf = (request: {
  readonly failure: UpgradeFailure;
  readonly placement: RepositoryPlacement;
}): UpgradeFailureOutcome => {
  const { failure, placement } = request;
  if (failure.kind === "version-one-unreadable" || failure.kind === "records-refused") {
    return {
      code: 1,
      text: `${["upgrade refused:", ...readFailureLinesOf({ failure }), NOTHING_CHANGED].join("\n")}\n`,
    };
  }
  const proof = mapProofRefusalToLines({ failure, placement });
  return {
    code: proof.code,
    text: `${[proof.code === 3 ? "upgrade incomplete:" : "upgrade refused:", ...proof.lines].join("\n")}\n`,
  };
};
