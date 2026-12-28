import type { ModuleExtension } from "../../../application/ports/host/module-extension.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { LocatedPieceFile } from "../../../application/ports/upgrade/rule-set-files.ts";
import type { SelectionRepository } from "../../../application/ports/upgrade/selection-repository.ts";
import type { AddressedCheck } from "../../../domain/language-layer/check-address-text.ts";
import type { DisciplineFile } from "../../../domain/records/upgrade/version-one-rule-set-types.ts";
import type {
  SelectionFileFailure,
  SelectionReadFailure,
} from "../../../domain/report/upgrade/version-one-read-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { DeclaredEditions } from "../../../domain/rule-set/edition-types.ts";
import type { EngineId } from "../../../domain/rule-set/identifier-types.ts";
import type {
  CheckExceptions,
  CheckSettingDeclarations,
} from "../../../domain/rule-set/rule-set-types.ts";
import type { ClauseAddress } from "../../../domain/rule-set/upgrade/clause-address-types.ts";
import {
  type ClauseIndex,
  clauseAddressText,
  findFirstOfEachDiscipline,
  readClauseEntries,
  readClauseEntry,
} from "../../../domain/rule-set/upgrade/clause-address.ts";
import type { DeclaredSettingRefusal } from "../../../domain/settings/check-settings/check-setting-refusal.ts";
import { editionPinOf } from "../../../domain/settings/check-settings/edition-pin.ts";
import type { JsonSettingValues } from "../../../domain/settings/check-settings/json-setting-values.ts";
import { createSettledEdition } from "../../../domain/settings/check-settings/settled-edition.ts";
import { RENAMED_SETTINGS } from "../../../domain/settings/settings-file.ts";
import { createDefaultClauseSettings } from "../../../domain/settings/upgrade/default-clause-settings.ts";
import type {
  ConsumerSelectionFile,
  ListedClause,
  UnrunState,
} from "../../../domain/settings/upgrade/selection/selection-file.ts";
import type {
  ClauseBinding,
  ClauseEditionReading,
  SelectionReading,
} from "../../../domain/settings/upgrade/selection/selection.ts";
import { mapRuleSetToRoot } from "../../hone-config-file/rule-set-root.ts";
import type { RuleSetFiles } from "../version-one-rule-sets/rule-set-files.ts";
import { mapGivenToClauseSettings } from "./clause-settings.ts";

type ResolvedClause = {
  readonly ruleSetRoot: AbsolutePath;
  readonly discipline: DisciplineFile;
  readonly piece: LocatedPieceFile;
  readonly binding: ClauseBinding;
  readonly exceptions: CheckExceptions;
  readonly declarations: CheckSettingDeclarations;
  readonly editions: DeclaredEditions;
  readonly checks: readonly AddressedCheck[];
};

const createFailedReading = (
  error: SelectionReadFailure,
): { readonly outcome: "failed"; readonly error: SelectionReadFailure } => ({
  outcome: "failed",
  error,
});

type ClauseRequest = {
  readonly ruleSetFiles: RuleSetFiles;
  readonly path: PathPort;
  readonly installRoot: AbsolutePath;
  readonly moduleExtension: ModuleExtension;
  readonly ruleSetRoot: AbsolutePath;
  readonly address: ClauseAddress;
  readonly mechanism: EngineId;
};

type MechanicalDefinition = Extract<
  DisciplineFile["clauses"][number],
  { readonly kind: "mechanical" }
>;

type DefinedClause = {
  readonly discipline: DisciplineFile;
  readonly definition: MechanicalDefinition;
};

const readDiscipline = (
  request: Omit<ClauseRequest, "mechanism">,
): Result<DisciplineFile, SelectionReadFailure> => {
  const held = request.ruleSetFiles.discipline({
    ruleSetRoot: request.ruleSetRoot,
    installRoot: request.installRoot,
    discipline: request.address.discipline,
  });
  if (held.outcome === "failed") {
    return held;
  }
  return held.value.held === "absent"
    ? createFailedReading({
        kind: "unknown-discipline",
        address: clauseAddressText({ address: request.address }),
      })
    : { outcome: "ok", value: held.value.file };
};

type JudgementRefusal = "judgement-clause-selected" | "judgement-clause-listed";

const readMechanicalClause = (
  request: Omit<ClauseRequest, "mechanism"> & { readonly judgementRefusal: JudgementRefusal },
): Result<DefinedClause, SelectionReadFailure> => {
  const address = clauseAddressText({ address: request.address });
  const discipline = readDiscipline(request);
  if (discipline.outcome === "failed") {
    return discipline;
  }
  const definition = discipline.value.clauses.find(
    (clause) => clause.id === request.address.clause,
  );
  if (definition === undefined) {
    return createFailedReading({ kind: "unknown-clause", address });
  }
  if (definition.kind === "judgement") {
    return createFailedReading({ kind: request.judgementRefusal, address });
  }
  return { outcome: "ok", value: { discipline: discipline.value, definition } };
};

const readDefinedClause = (request: ClauseRequest): Result<DefinedClause, SelectionReadFailure> => {
  const defined = readMechanicalClause({
    ...request,
    judgementRefusal: "judgement-clause-selected",
  });
  if (defined.outcome === "failed") {
    return defined;
  }
  if (!defined.value.definition.mechanisms.includes(request.mechanism)) {
    return createFailedReading({
      kind: "mechanism-not-allowed",
      address: clauseAddressText({ address: request.address }),
      mechanism: request.mechanism,
    });
  }
  return defined;
};

type PieceRequest = ClauseRequest & { readonly discipline: DisciplineFile };

const createPieceMissing = (request: PieceRequest): SelectionReadFailure => ({
  kind: "piece-missing",
  address: clauseAddressText({ address: request.address }),
  mechanism: request.mechanism,
});

const readPiece = (request: PieceRequest): Result<LocatedPieceFile, SelectionReadFailure> => {
  const held = request.ruleSetFiles.piece({
    ruleSetRoot: request.ruleSetRoot,
    installRoot: request.installRoot,
    discipline: request.discipline,
    mechanism: request.mechanism,
  });
  if (held.outcome === "failed") {
    return held;
  }
  return held.value.held === "absent"
    ? createFailedReading(createPieceMissing(request))
    : { outcome: "ok", value: held.value.file };
};

type PieceEntry = {
  readonly piece: LocatedPieceFile;
  readonly pieceRoot: string;
  readonly settings: unknown;
  readonly declarations: CheckSettingDeclarations;
  readonly editions: DeclaredEditions;
};

const readPieceEntry = (request: PieceRequest): Result<PieceEntry, SelectionReadFailure> => {
  const runner = request.ruleSetFiles.runner({
    installRoot: request.installRoot,
    mechanism: request.mechanism,
    moduleExtension: request.moduleExtension,
  });
  if (runner === "absent") {
    return createFailedReading({ kind: "runner-missing", mechanism: request.mechanism });
  }
  const piece = readPiece(request);
  if (piece.outcome === "failed") {
    return piece;
  }
  const entry = piece.value.clauses.find(
    (candidate) => candidate.clause === request.address.clause,
  );
  if (entry === undefined) {
    return createFailedReading(createPieceMissing(request));
  }
  return {
    outcome: "ok",
    value: {
      piece: piece.value,
      pieceRoot: entry.pieceRoot,
      settings: entry.settings,
      declarations: entry.clauseSettings,
      editions: entry.editions,
    },
  };
};

const createResolvedClause = (request: {
  readonly clauseRequest: ClauseRequest;
  readonly defined: DefinedClause;
  readonly entry: PieceEntry;
  readonly checks: readonly AddressedCheck[];
}): ResolvedClause => {
  const { clauseRequest, defined, entry } = request;
  return {
    ruleSetRoot: clauseRequest.ruleSetRoot,
    checks: request.checks,
    discipline: defined.discipline,
    piece: entry.piece,
    exceptions: defined.definition.exceptions,
    declarations: entry.declarations,
    editions: entry.editions,
    binding: {
      mechanism: clauseRequest.mechanism,
      clause: {
        address: clauseRequest.address,
        anchor: defined.definition.anchor,
        pieceRoot: entry.pieceRoot,
        settings: entry.settings,
        clauseSettings: createDefaultClauseSettings({ declarations: entry.declarations }),
        edition: entry.editions.default,
      },
    },
  };
};

const resolveClause = (request: {
  readonly ruleSetFiles: RuleSetFiles;
  readonly path: PathPort;
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly moduleExtension: ModuleExtension;
  readonly ruleSets: ConsumerSelectionFile["ruleSets"];
  readonly address: ClauseAddress;
  readonly mechanism: EngineId;
}): Result<ResolvedClause, SelectionReadFailure> => {
  const root = mapRuleSetToRoot({
    ...request,
    ruleSet: request.address.ruleSet,
    ruleSets: request.ruleSets.map(([name, location]) => ({ name, location })),
  });
  if (root.outcome === "failed") {
    return root;
  }
  const clauseRequest = { ...request, ruleSetRoot: root.value };
  const defined = readDefinedClause(clauseRequest);
  if (defined.outcome === "failed") {
    return defined;
  }
  const entry = readPieceEntry({ ...clauseRequest, discipline: defined.value.discipline });
  if (entry.outcome === "failed") {
    return entry;
  }
  const checks = request.ruleSetFiles.checks({
    installRoot: request.installRoot,
    clause: request.address,
  });
  if (checks.outcome === "failed") {
    return checks;
  }
  return {
    outcome: "ok",
    value: createResolvedClause({
      clauseRequest,
      defined: defined.value,
      entry: entry.value,
      checks: checks.value,
    }),
  };
};

const addressOf = (request: { readonly resolved: ResolvedClause }): ClauseAddress =>
  request.resolved.binding.clause.address;

type DisciplineClause = {
  readonly discipline: DisciplineFile;
  readonly clause: ClauseAddress;
};

const findUnlistedClauses = (request: {
  readonly clauses: ClauseIndex<ListedClause>;
  readonly representative: DisciplineClause;
}): readonly ClauseAddress[] =>
  request.representative.discipline.clauses
    .filter((definition) => definition.kind === "mechanical")
    .map((definition): ClauseAddress => ({
      ...request.representative.clause,
      clause: definition.id,
    }))
    .filter((clause) => readClauseEntry({ index: request.clauses, clause }) === undefined);

const findUncoveredClauses = (request: {
  readonly listed: readonly DisciplineClause[];
  readonly clauses: ClauseIndex<ListedClause>;
}): readonly ClauseAddress[] =>
  findFirstOfEachDiscipline({ members: request.listed }).flatMap((representative) =>
    findUnlistedClauses({ clauses: request.clauses, representative }),
  );

type SelectionRequest = {
  readonly ruleSetFiles: RuleSetFiles;
  readonly path: PathPort;
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly moduleExtension: ModuleExtension;
  readonly file: ConsumerSelectionFile;
  readonly filePath: string;
};

const createAdoptedEntries = (request: {
  readonly file: ConsumerSelectionFile;
}): readonly (readonly [ClauseAddress, EngineId])[] =>
  readClauseEntries({ index: request.file.clauses }).flatMap(
    ({ clause, choice }): readonly (readonly [ClauseAddress, EngineId])[] =>
      choice.state === "run" ? [[clause, choice.mechanism]] : [],
  );

const createUnrunEntries = (request: {
  readonly file: ConsumerSelectionFile;
}): readonly (readonly [ClauseAddress, UnrunState])[] =>
  readClauseEntries({ index: request.file.clauses }).flatMap(
    ({ clause, choice }): readonly (readonly [ClauseAddress, UnrunState])[] =>
      choice.state === "run" ? [] : [[clause, choice.state]],
  );

const resolveClauses = (
  request: SelectionRequest,
): Result<readonly ResolvedClause[], SelectionReadFailure> =>
  createAdoptedEntries(request).reduce<Result<readonly ResolvedClause[], SelectionReadFailure>>(
    (sofar, [address, mechanism]) =>
      appendClause({
        sofar,
        resolve: () =>
          resolveClause({ ...request, ruleSets: request.file.ruleSets, address, mechanism }),
      }),
    { outcome: "ok", value: [] },
  );

type UnrunClause = DisciplineClause & { readonly state: UnrunState };

const readUnrunClause = (
  request: SelectionRequest & { readonly address: ClauseAddress; readonly state: UnrunState },
): Result<UnrunClause, SelectionReadFailure> => {
  const root = mapRuleSetToRoot({
    ...request,
    ruleSet: request.address.ruleSet,
    ruleSets: request.file.ruleSets.map(([name, location]) => ({ name, location })),
  });
  if (root.outcome === "failed") {
    return root;
  }
  const defined = readMechanicalClause({
    ...request,
    ruleSetRoot: root.value,
    judgementRefusal: "judgement-clause-listed",
  });
  return defined.outcome === "failed"
    ? defined
    : {
        outcome: "ok",
        value: {
          discipline: defined.value.discipline,
          clause: request.address,
          state: request.state,
        },
      };
};

const readUnrunClauses = (
  request: SelectionRequest,
): Result<readonly UnrunClause[], SelectionReadFailure> =>
  createUnrunEntries(request).reduce<Result<readonly UnrunClause[], SelectionReadFailure>>(
    (sofar, [address, state]) =>
      appendClause({ sofar, resolve: () => readUnrunClause({ ...request, address, state }) }),
    { outcome: "ok", value: [] },
  );

const mapIndexToAddresses = (request: {
  readonly unrun: readonly UnrunClause[];
  readonly state: UnrunState;
}): readonly ClauseAddress[] =>
  request.unrun.filter((unrun) => unrun.state === request.state).map(({ clause }) => clause);

const appendClause = <Clause>(request: {
  readonly sofar: Result<readonly Clause[], SelectionReadFailure>;
  readonly resolve: () => Result<Clause, SelectionReadFailure>;
}): Result<readonly Clause[], SelectionReadFailure> => {
  if (request.sofar.outcome === "failed") {
    return request.sofar;
  }
  const clause = request.resolve();
  if (clause.outcome === "failed") {
    return clause;
  }
  return { outcome: "ok", value: [...request.sofar.value, clause.value] };
};

const editionReadingsOf = (request: {
  readonly resolved: readonly ResolvedClause[];
}): readonly ClauseEditionReading[] =>
  request.resolved
    .filter(({ editions }) => editions.declared.length > 1)
    .map(({ binding, editions }) => ({
      address: binding.clause.address,
      mechanism: binding.mechanism,
      edition: binding.clause.edition,
      latest: editions.latest,
    }));

const createSelectionReading = (request: {
  readonly resolved: readonly ResolvedClause[];
  readonly unrun: readonly UnrunClause[];
  readonly file: ConsumerSelectionFile;
}): SelectionReading => ({
  selection: {
    selected: request.resolved.map(({ binding, exceptions }) => ({
      address: binding.clause.address,
      mechanism: binding.mechanism,
      exceptions,
    })),
    uncovered: findUncoveredClauses({
      listed: [
        ...request.resolved.map((resolved) => ({
          discipline: resolved.discipline,
          clause: addressOf({ resolved }),
        })),
        ...request.unrun,
      ],
      clauses: request.file.clauses,
    }),
    notAdopted: mapIndexToAddresses({ unrun: request.unrun, state: "not-adopted" }),
    notRun: mapIndexToAddresses({ unrun: request.unrun, state: "not-run" }),
    editions: editionReadingsOf({ resolved: request.resolved }),
  },
  bindings: request.resolved.map(({ binding }) => binding),
  clauseRoots: request.resolved.map((resolved) => ({
    clause: addressOf({ resolved }),
    ruleSetRoot: resolved.ruleSetRoot,
    checks: resolved.checks,
  })),
  excluded: request.file.exclude,
  eslintConfigRoots: request.file.eslintConfigRoots,
  fileExceptionWhyChains: request.file.fileExceptionWhyChains,
});

const createGivenClauseSettings = (request: {
  readonly file: ConsumerSelectionFile;
  readonly address: ClauseAddress;
}): JsonSettingValues | undefined =>
  readClauseEntry({ index: request.file.clauseSettings, clause: request.address })?.values;

const mapGivenToCurrentNames = (request: {
  readonly given: JsonSettingValues;
  readonly declarations: CheckSettingDeclarations;
}): JsonSettingValues =>
  Object.fromEntries(
    Object.entries(request.given).map(([settingName, settingValue]) => {
      const renamed = RENAMED_SETTINGS.find(({ pieceName }) => pieceName === settingName);
      return [
        renamed !== undefined && Object.hasOwn(request.declarations, renamed.name)
          ? renamed.name
          : settingName,
        settingValue,
      ];
    }),
  );

const createClauseSettingRefusal = (request: {
  readonly path: string;
  readonly clause: ClauseAddress;
  readonly refusal: DeclaredSettingRefusal;
}): Result<never, SelectionReadFailure> => {
  const { clause, refusal } = request;
  return createFailedReading({
    kind: "file-malformed",
    path: request.path,
    detail: {
      kind: "version-one-settings",
      faults: [{ kind: "clause-setting-refused", clause, refusal }],
    },
  });
};

const createSettledClause = (request: {
  readonly clause: ResolvedClause;
  readonly file: ConsumerSelectionFile;
  readonly path: string;
}): Result<ResolvedClause, SelectionReadFailure> => {
  const address = addressOf({ resolved: request.clause });
  const { pin, rest } = editionPinOf({
    given: createGivenClauseSettings({ file: request.file, address }),
  });
  const edition = createSettledEdition({
    editions: request.clause.editions,
    pin,
    checkEditions: request.file.checkEditions,
  });
  if (edition.outcome === "failed") {
    return createClauseSettingRefusal({
      path: request.path,
      clause: address,
      refusal: edition.error,
    });
  }
  const clauseSettings = mapGivenToClauseSettings({
    declarations: request.clause.declarations,
    given:
      rest === undefined
        ? undefined
        : mapGivenToCurrentNames({ given: rest, declarations: request.clause.declarations }),
  });
  if (clauseSettings.outcome === "failed") {
    return createClauseSettingRefusal({
      path: request.path,
      clause: address,
      refusal: clauseSettings.error,
    });
  }
  const { binding } = request.clause;
  return {
    outcome: "ok",
    value: {
      ...request.clause,
      binding: {
        ...binding,
        clause: { ...binding.clause, clauseSettings: clauseSettings.value, edition: edition.value },
      },
    },
  };
};

const applyClauseSettings = (request: {
  readonly resolved: readonly ResolvedClause[];
  readonly file: ConsumerSelectionFile;
  readonly path: string;
}): Result<readonly ResolvedClause[], SelectionReadFailure> =>
  request.resolved.reduce<Result<readonly ResolvedClause[], SelectionReadFailure>>(
    (sofar, clause) =>
      appendClause({
        sofar,
        resolve: () => createSettledClause({ clause, file: request.file, path: request.path }),
      }),
    { outcome: "ok", value: [] },
  );

export const createSelection = (
  request: SelectionRequest,
): Result<SelectionReading, SelectionReadFailure> => {
  const resolved = resolveClauses(request);
  if (resolved.outcome === "failed") {
    return resolved;
  }
  const settled = applyClauseSettings({
    resolved: resolved.value,
    file: request.file,
    path: request.filePath,
  });
  if (settled.outcome === "failed") {
    return settled;
  }
  const unrun = readUnrunClauses(request);
  if (unrun.outcome === "failed") {
    return unrun;
  }
  return {
    outcome: "ok",
    value: createSelectionReading({
      resolved: settled.value,
      unrun: unrun.value,
      file: request.file,
    }),
  };
};

export const createSelectionRepository = (request: {
  readonly ruleSetFiles: RuleSetFiles;
  readonly path: PathPort;
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly moduleExtension: ModuleExtension;
  readonly filePath: string;
  readonly selectionFile: () => Result<ConsumerSelectionFile, SelectionFileFailure>;
}): SelectionRepository => ({
  read: () => {
    const file = request.selectionFile();
    return file.outcome === "failed" ? file : createSelection({ ...request, file: file.value });
  },
});
