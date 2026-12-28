import { z } from "zod";

import type { DirectoryPort } from "../../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type {
  ClauseNaming,
  VersionOnePiece,
  VersionOneTeamClause,
  VersionOneTeamLayout,
} from "../../../application/ports/upgrade/version-one-team-layout.ts";
import type { RecordKind } from "../../../domain/language-layer/symptom-catalogue.ts";
import type {
  DisciplineFile,
  PieceFile,
} from "../../../domain/records/upgrade/version-one-rule-set-types.ts";
import type { UpgradeReadFailure } from "../../../domain/report/upgrade/upgrade-read-failure.ts";
import type { UpgradeLoadFailure } from "../../../domain/report/upgrade/version-one-load-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { isAbsolutePath } from "../../../domain/repository/absolute-path.ts";
import { createAbsolutePath } from "../../../domain/repository/create-absolute-path.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { isRepoPath } from "../../../domain/repository/repo-path.ts";
import type { Result } from "../../../domain/result.ts";
import type { EngineId, RuleSetName } from "../../../domain/rule-set/identifier-types.ts";
import { createRuleSetFacts } from "../../../domain/rule-set/rule-set-facts.ts";
import { readClauseEntries } from "../../../domain/rule-set/upgrade/clause-address.ts";
import type { DisciplineId } from "../../../domain/rule-set/upgrade/version-one-identifier-types.ts";
import type { VersionOneRuleSetFault } from "../../../domain/rule-set/upgrade/version-one-rule-set-fault.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type {
  ConsumerSelectionFile,
  RuleSetLocation,
} from "../../../domain/settings/upgrade/selection/selection-file.ts";
import { createItemRoot } from "../../content-files/item-folders/item-root.ts";
import { readBoundCatalogue } from "../../content-files/symptom-catalogues/bound-catalogue.ts";
import { versionOneRuleFilesOf } from "../../content-files/symptom-catalogues/read-symptom-catalogue.ts";
import { mapRuleSetToRoot } from "../../hone-config-file/rule-set-root.ts";
import { repoPathSchema } from "../../hone-records-folder/repo-path.ts";
import { readVersionOneAdditions } from "../version-one-clauses/version-one-additions.ts";
import { versionOneEngineNameOf } from "../version-one-rule-sets/version-one-engine-id.ts";
import { disciplineIdSchema } from "../version-one-rule-sets/version-one-identifier-schemas.ts";
import {
  pieceFilePath,
  readPieceFile,
  readSummarisedDisciplineFile,
  type SummarisedDiscipline,
} from "../version-one-rule-sets/version-one-rule-set-reader.ts";
import { mapClauseToNamesKey } from "./clause-names-key.ts";
import { readVersionTwoNames, VERSION_TWO_NAMES_FILE } from "./version-two-names.ts";

export type TeamLayoutSources = {
  readonly fileText: FileTextPort;
  readonly directory: DirectoryPort;
  readonly path: PathPort;
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly toolRecordKinds: readonly RecordKind[];
};

export type TeamRuleSet = { readonly name: RuleSetName; readonly location: RuleSetLocation };

type PlacedTeamRuleSet = TeamLayoutSources & {
  readonly ruleSet: TeamRuleSet;
  readonly root: AbsolutePath;
};

type HeldPiece = { readonly mechanism: EngineId; readonly file: PieceFile };

type FolderFile = VersionOnePiece["files"][number];

type MechanicalDefinition = Extract<
  DisciplineFile["clauses"][number],
  { readonly kind: "mechanical" }
>;

type Read<Value> = Result<Value, UpgradeReadFailure>;

const RULES_FOLDER = "rules";

const VERSION_ONE_RULE_FILE = "discipline.json";

const VERSION_ONE_ENGINES_FOLDER = "mechanisms";

const PIECE_FILE = "piece.json";

const PATH_SEPARATOR = "/";

const createRuleSetInvalid = (request: {
  readonly path: string;
  readonly fault: VersionOneRuleSetFault;
}): Read<never> => ({
  outcome: "failed",
  error: { kind: "rule-set-invalid", path: request.path, fault: request.fault },
});

const createTeamRepoPath = (
  request: PlacedTeamRuleSet & { readonly segments: readonly string[] },
): RepoPath => {
  const { location } = request.ruleSet;
  return repoPathSchema.parse(
    [...(location.location === "repo-root" ? [] : [location.path]), ...request.segments].join(
      PATH_SEPARATOR,
    ),
  );
};

const disciplineIdsOf = (request: PlacedTeamRuleSet): Read<readonly DisciplineId[]> => {
  const rules = request.path.join({ segments: [request.root, RULES_FOLDER] });
  if (!isAbsolutePath(rules) || request.fileText.exists({ path: rules }) === "absent") {
    return { outcome: "ok", value: [] };
  }
  const entries = request.directory.list({ path: rules });
  if (entries.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "file-unreadable", path: entries.error.path, detail: entries.error.detail },
    };
  }
  return {
    outcome: "ok",
    value: entries.value.flatMap((entry) => {
      const id = disciplineIdSchema.safeParse(entry.name);
      return entry.kind === "directory" &&
        id.success &&
        request.fileText.exists({
          path: request.path.join({ segments: [rules, entry.name, VERSION_ONE_RULE_FILE] }),
        }) === "present"
        ? [id.data]
        : [];
    }),
  };
};

const heldPiecesOf = (
  request: PlacedTeamRuleSet & { readonly discipline: DisciplineFile },
): Read<readonly HeldPiece[]> => {
  const mechanisms = [
    ...new Set(
      request.discipline.clauses.flatMap((clause) =>
        clause.kind === "mechanical" ? clause.mechanisms : [],
      ),
    ),
  ];
  const held = everyOk({
    entries: mechanisms,
    resolve: (mechanism): Read<readonly HeldPiece[]> => {
      const place = { ...request, ruleSetRoot: request.root, mechanism };
      if (
        request.fileText.exists({
          path: pieceFilePath({ ...place, discipline: request.discipline.id }),
        }) === "absent"
      ) {
        return { outcome: "ok", value: [] };
      }
      const file = readPieceFile(place);
      return file.outcome === "failed"
        ? file
        : { outcome: "ok", value: [{ mechanism, file: file.value }] };
    },
  });
  return held.outcome === "failed" ? held : { outcome: "ok", value: held.value.flat() };
};

type WithinFolder = { readonly folder: AbsolutePath; readonly within: readonly string[] };

const mapNamesToFolderPath = (
  request: WithinFolder,
): Read<{ readonly file: RepoPath; readonly path: AbsolutePath }> => {
  const file = request.within.join(PATH_SEPARATOR);
  return isRepoPath(file)
    ? {
        outcome: "ok",
        value: { file, path: createAbsolutePath({ root: request.folder, file }) },
      }
    : createRuleSetInvalid({
        path: request.folder,
        fault: { kind: "path-not-in-repository", file },
      });
};

const readFolderFile = (
  request: PlacedTeamRuleSet & { readonly file: RepoPath; readonly placed: AbsolutePath },
): Read<readonly FolderFile[]> => {
  const { file, placed: path } = request;
  const text = request.fileText.read({ path });
  return text.outcome === "failed"
    ? { outcome: "failed", error: { kind: "file-unreadable", path, detail: text.error.detail } }
    : { outcome: "ok", value: [{ file, text: text.value }] };
};

const readFolderFiles = (
  request: PlacedTeamRuleSet & WithinFolder & { readonly listed: AbsolutePath },
): Read<readonly FolderFile[]> => {
  const entries = request.directory.list({ path: request.listed });
  if (entries.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "file-unreadable", path: entries.error.path, detail: entries.error.detail },
    };
  }
  const files = everyOk({
    entries: entries.value.filter(
      (entry) => request.within.length > 0 || entry.name !== PIECE_FILE,
    ),
    resolve: (entry): Read<readonly FolderFile[]> => {
      const within = [...request.within, entry.name];
      const placed = mapNamesToFolderPath({ ...request, within });
      if (placed.outcome === "failed") return placed;
      return entry.kind === "directory"
        ? readFolderFiles({ ...request, within, listed: placed.value.path })
        : readFolderFile({ ...request, file: placed.value.file, placed: placed.value.path });
    },
  });
  return files.outcome === "failed" ? files : { outcome: "ok", value: files.value.flat() };
};

const PIECE_MODULE_SETTINGS: Readonly<Record<EngineId, z.ZodType<string>>> = {
  walker: z.looseObject({ module: z.string() }).transform(({ module }) => module),
  eslint: z.looseObject({ pluginModule: z.string() }).transform(({ pluginModule }) => pluginModule),
  oxlint: z.never(),
  review: z.never(),
};

const moduleOf = (request: {
  readonly mechanism: EngineId;
  readonly settings: unknown;
}): RepoPath | undefined => {
  const module = PIECE_MODULE_SETTINGS[request.mechanism].safeParse(request.settings).data;
  return module !== undefined && isRepoPath(module) ? module : undefined;
};

const readVersionOnePiece = (
  request: PlacedTeamRuleSet & {
    readonly discipline: DisciplineId;
    readonly held: HeldPiece;
    readonly entry: PieceFile["clauses"][number];
  },
): Read<VersionOnePiece> => {
  const { held, entry } = request;
  const segments = [
    VERSION_ONE_ENGINES_FOLDER,
    versionOneEngineNameOf(held.mechanism),
    request.discipline,
  ];
  const folder = createTeamRepoPath({ ...request, segments });
  const absolute = createAbsolutePath({ root: request.repoRoot, file: folder });
  const module = moduleOf({ mechanism: held.mechanism, settings: entry.settings });
  if (module === undefined) {
    return createRuleSetInvalid({
      path: request.path.join({ segments: [absolute, PIECE_FILE] }),
      fault: { kind: "piece-module-missing", clause: entry.clause },
    });
  }
  const files = readFolderFiles({
    ...request,
    folder: absolute,
    within: [],
    listed: absolute,
  });
  return files.outcome === "failed"
    ? files
    : {
        outcome: "ok",
        value: {
          mechanism: held.mechanism,
          settings: entry.settings,
          checkSettings: entry.clauseSettings,
          editions: entry.editions,
          folder,
          module,
          files: files.value,
        },
      };
};

const createTeamClause = (
  request: PlacedTeamRuleSet & {
    readonly summarised: SummarisedDiscipline;
    readonly pieces: readonly HeldPiece[];
    readonly names: ReadonlyMap<string, ClauseNaming>;
    readonly definition: MechanicalDefinition;
  },
): Read<VersionOneTeamClause> => {
  const { definition, summarised } = request;
  const discipline = summarised.file.id;
  const pieces = everyOk({
    entries: request.pieces.flatMap((held) => {
      const entry = held.file.clauses.find(({ clause }) => clause === definition.id);
      return entry === undefined ? [] : [{ held, entry }];
    }),
    resolve: ({ held, entry }) => readVersionOnePiece({ ...request, discipline, held, entry }),
  });
  return pieces.outcome === "failed"
    ? pieces
    : {
        outcome: "ok",
        value: {
          clause: { ruleSet: { name: request.ruleSet.name }, discipline, clause: definition.id },
          naming: request.names.get(mapClauseToNamesKey({ discipline, clause: definition.id })) ?? {
            naming: "unnamed",
          },
          summary: summarised.summaries.get(definition.id) ?? definition.id,
          anchor: definition.anchor,
          exceptions: definition.exceptions,
          cases: definition.cases,
          pieces: pieces.value,
        },
      };
};

type DisciplineLayout = {
  readonly clauses: readonly VersionOneTeamClause[];
  readonly files: readonly RepoPath[];
};

const readDisciplineLayout = (
  request: PlacedTeamRuleSet & {
    readonly discipline: DisciplineId;
    readonly names: ReadonlyMap<string, ClauseNaming>;
  },
): Read<DisciplineLayout> => {
  const summarised = readSummarisedDisciplineFile({
    fileText: request.fileText,
    path: request.path.join({
      segments: [request.root, RULES_FOLDER, request.discipline, VERSION_ONE_RULE_FILE],
    }),
    discipline: request.discipline,
  });
  if (summarised.outcome === "failed") return summarised;
  const pieces = heldPiecesOf({ ...request, discipline: summarised.value.file });
  if (pieces.outcome === "failed") return pieces;
  const clauses = everyOk({
    entries: summarised.value.file.clauses.flatMap((definition) =>
      definition.kind === "mechanical" ? [definition] : [],
    ),
    resolve: (definition) =>
      createTeamClause({
        ...request,
        summarised: summarised.value,
        pieces: pieces.value,
        definition,
      }),
  });
  const files = [
    [RULES_FOLDER, request.discipline, VERSION_ONE_RULE_FILE],
    ...pieces.value.map(({ mechanism }) => [
      VERSION_ONE_ENGINES_FOLDER,
      versionOneEngineNameOf(mechanism),
      request.discipline,
      PIECE_FILE,
    ]),
  ].map((segments) => createTeamRepoPath({ ...request, segments }));
  if (clauses.outcome === "failed") return clauses;
  return { outcome: "ok", value: { clauses: clauses.value, files } };
};

const findUnclaimedName = (request: {
  readonly names: ReadonlyMap<string, unknown>;
  readonly clauses: readonly VersionOneTeamClause[];
}): string | undefined => {
  const claimed = new Set(request.clauses.map(({ clause }) => mapClauseToNamesKey(clause)));
  return [...request.names.keys()].find((name) => !claimed.has(name));
};

export const readVersionOneTeamLayout = (
  request: PlacedTeamRuleSet,
): Read<VersionOneTeamLayout> => {
  const namesPath = request.path.join({ segments: [request.root, VERSION_TWO_NAMES_FILE] });
  const namesFile = createTeamRepoPath({ ...request, segments: [VERSION_TWO_NAMES_FILE] });
  const read = readVersionTwoNames({ fileText: request.fileText, path: namesPath });
  if (read.outcome === "failed") return read;
  const names = new Map(
    [...read.value.clauses].map(([clause, { check, title }]): readonly [string, ClauseNaming] => [
      clause,
      { naming: "named", check, title },
    ]),
  );
  const disciplines = disciplineIdsOf(request);
  if (disciplines.outcome === "failed") return disciplines;
  const layouts = everyOk({
    entries: disciplines.value,
    resolve: (discipline) => readDisciplineLayout({ ...request, discipline, names }),
  });
  if (layouts.outcome === "failed") return layouts;
  const clauses = layouts.value.flatMap((layout) => layout.clauses);
  const unclaimed = findUnclaimedName({ names, clauses });
  return unclaimed === undefined
    ? {
        outcome: "ok",
        value: {
          ruleSet: { name: request.ruleSet.name },
          location: request.ruleSet.location,
          namesFile,
          clauses,
          definitions: read.value.definitions,
          versionOneFiles: layouts.value.flatMap((layout) => layout.files),
        },
      }
    : createRuleSetInvalid({
        path: namesPath,
        fault: { kind: "name-without-clause", name: unclaimed, ruleSet: request.ruleSet.name },
      });
};

export const findUsedTeamRuleSets = (selection: ConsumerSelectionFile): readonly TeamRuleSet[] => {
  const used = new Set(
    readClauseEntries({ index: selection.clauses }).flatMap(({ clause: { ruleSet } }) => {
      const facts = createRuleSetFacts({ ruleSet });
      return facts.filesRoot === "declared-location" ? [facts.ruleSet.name] : [];
    }),
  );
  return selection.ruleSets.flatMap(([name, location]) =>
    used.has(name) ? [{ name, location }] : [],
  );
};

const mapRuleSetToPlaced = (
  request: TeamLayoutSources & { readonly ruleSet: TeamRuleSet },
): Read<PlacedTeamRuleSet> => {
  const root = mapRuleSetToRoot({
    ...request,
    ruleSet: { name: request.ruleSet.name },
    ruleSets: [request.ruleSet],
  });
  return root.outcome === "failed"
    ? root
    : { outcome: "ok", value: { ...request, root: root.value } };
};

const refuseHalfUpgraded = (request: PlacedTeamRuleSet): Read<readonly VersionOneTeamLayout[]> => {
  const files = versionOneRuleFilesOf({
    ...request,
    itemRoot: createItemRoot({ ruleSetRoot: request.root }),
  });
  if (files.outcome === "failed") {
    return files;
  }
  return files.value.length > 0
    ? {
        outcome: "failed",
        error: { kind: "rule-set-half-upgraded", path: request.root, files: files.value },
      }
    : { outcome: "ok", value: [] };
};

const readNeededLayouts = (request: PlacedTeamRuleSet): Read<readonly VersionOneTeamLayout[]> => {
  const held = readBoundCatalogue({
    ...request,
    ruleSetRoot: request.root,
    ruleSet: { name: request.ruleSet.name },
    inheritedRecordKinds: request.toolRecordKinds,
    readAdditions: readVersionOneAdditions,
  });
  if (held.outcome === "ok") {
    return held.value.held === "catalogue"
      ? refuseHalfUpgraded(request)
      : { outcome: "ok", value: [] };
  }
  if (held.error.kind !== "rule-set-not-upgraded") {
    return held;
  }
  const layout = readVersionOneTeamLayout(request);
  return layout.outcome === "failed" ? layout : { outcome: "ok", value: [layout.value] };
};

export const versionOneTeamLayoutsOf = (
  request: TeamLayoutSources & { readonly selection: ConsumerSelectionFile },
): Result<readonly VersionOneTeamLayout[], UpgradeLoadFailure> => {
  const layouts = everyOk({
    entries: findUsedTeamRuleSets(request.selection),
    resolve: (ruleSet): Read<readonly VersionOneTeamLayout[]> => {
      const placed = mapRuleSetToPlaced({ ...request, ruleSet });
      return placed.outcome === "failed" ? placed : readNeededLayouts(placed.value);
    },
  });
  return layouts.outcome === "failed" ? layouts : { outcome: "ok", value: layouts.value.flat() };
};
