import { z } from "zod";

import type {
  ModuleLoad,
  ModuleLoaderPort,
} from "../../../../application/ports/host/module-loader-port.ts";
import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import type { VendoredChanges } from "../../../../domain/repository/vendored-changes.ts";
import type { Result } from "../../../../domain/result.ts";
import type { CheckScope } from "../../../../domain/rule-set/authored-rule-set-types.ts";
import type { CheckBinding } from "../../../../domain/runner/check-binding.ts";
import type { RunnerFailure } from "../../../../domain/runner/runner-failure.ts";
import type { TypeNeed } from "../../../../domain/runner/type-need.ts";
import type { GeneratedFiles, Layer } from "../../../../domain/settings/conventions.ts";
import type { FolderFixtures } from "../../../../domain/settings/folder-fixtures.ts";
import type { TestFiles } from "../../../../domain/settings/test-files.ts";
import { mapFileToCheckScopes } from "../../protocol/check-scope/source-scope.ts";
import { createPieceResultSchema } from "./piece-result-schema.ts";
import type { WalkerFile, WalkerRepository } from "./pieces/walker-piece.ts";
import type { SyntaxApi } from "./toolchain/typescript-parse.ts";
import {
  createOldNamesFailures,
  createPieceInvalidFailure,
  createPiecesOnOldNamesFailure,
  createPieceThrewFailure,
  readPieceAnswer,
} from "./walker-piece-failure.ts";

export type SelectedWalkerBinding = {
  readonly modulePath: string;
  readonly binding: CheckBinding;
};

export type LoadedPreparedWalkerCheck = {
  readonly createFileCheck: (request: WalkerFile) => unknown;
  readonly readHits: () => unknown;
};

export type PreparedWalkerPiece = {
  readonly typeNeed?: TypeNeed;
  readonly modulePath: string;
  readonly bindings: readonly CheckBinding[];
  readonly check: LoadedPreparedWalkerCheck;
};

export type PieceConventions = {
  readonly layers?: readonly Layer[];
  readonly uncheckedFiles?: readonly RepoPath[];
  readonly generated?: readonly GeneratedFiles[];
  readonly fixtures?: readonly FolderFixtures[];
};

export type MapBindingsToConventions = (request: {
  readonly bindings: readonly CheckBinding[];
}) => PieceConventions;

export type PrepareWalkerPiecesRequest = {
  readonly selected: readonly SelectedWalkerBinding[];
  readonly repository: WalkerRepository;
  readonly mapBindingsToConventions: MapBindingsToConventions;
  readonly syntaxApi: SyntaxApi;
  readonly modules: ModuleLoaderPort;
};

export type PrepareWalkerPiecesResult = Result<readonly PreparedWalkerPiece[], RunnerFailure>;

type PreparedWalkerPieceResult = Result<PreparedWalkerPiece, RunnerFailure>;

const preparationCallSchema = z.function({
  input: [z.unknown()],
  output: z.unknown(),
});

const registeredWalkerPieceModuleSchema = z.object({
  check: z.object({ createPreparedCheck: preparationCallSchema }),
});

const oldEntryModuleSchema = z.object({
  check: z.object({ createCheck: preparationCallSchema }),
});

const moduleMembersSchema = z.object({ check: z.unknown() });

const preparedMembersSchema = z.object({ value: z.unknown() });

const loadedPreparedWalkerCheckSchema = z.object({
  createFileCheck: z.function({ input: [z.unknown()], output: z.unknown() }),
  readHits: z.function({ input: [], output: z.unknown() }),
});

const walkerPreparationResultSchema = createPieceResultSchema({
  value: loadedPreparedWalkerCheckSchema,
});

type ImplementationGroup = {
  readonly selected: SelectedWalkerBinding;
  readonly bindings: readonly CheckBinding[];
};

const isSameImplementation = (left: SelectedWalkerBinding, right: SelectedWalkerBinding) =>
  left.modulePath === right.modulePath &&
  left.binding.typeNeed === right.binding.typeNeed &&
  left.binding.scope === right.binding.scope;

const createImplementationGroups = (request: {
  readonly selected: readonly SelectedWalkerBinding[];
}): readonly ImplementationGroup[] =>
  request.selected
    .filter(
      (selected, index) =>
        request.selected.findIndex((earlier) => isSameImplementation(earlier, selected)) === index,
    )
    .map((selected) => ({
      selected,
      bindings: request.selected
        .filter((member) => isSameImplementation(member, selected))
        .map((member) => member.binding),
    }));

export const createConventionsByReaders =
  (options: {
    readonly layers: readonly Layer[];
    readonly uncheckedFiles: readonly RepoPath[];
    readonly generated: readonly GeneratedFiles[];
    readonly fixtures: readonly FolderFixtures[];
    readonly readVendoredChanges: () => VendoredChanges;
  }): MapBindingsToConventions =>
  ({ bindings }) => {
    const read = new Set(bindings.flatMap((binding) => binding.conventions ?? []));
    return {
      uncheckedFiles: options.uncheckedFiles,
      ...(read.has("layers") ? { layers: options.layers } : {}),
      ...(read.has("generated") ? { generated: options.generated } : {}),
      ...(read.has("fixtures") ? { fixtures: options.fixtures } : {}),
      ...(read.has("vendored") ? { readVendoredChanges: options.readVendoredChanges } : {}),
    };
  };

const SKIPPED_FILE = { outcome: "ok", value: { kind: "skipped" } } as const;

const createScopedCheck = (request: {
  readonly check: LoadedPreparedWalkerCheck;
  readonly scope: CheckScope | undefined;
  readonly testFiles: TestFiles;
}): LoadedPreparedWalkerCheck => {
  const { check, scope, testFiles } = request;
  if (scope === undefined) return check;
  return {
    createFileCheck: (file) =>
      mapFileToCheckScopes({ file: file.file, testFiles }).includes(scope)
        ? check.createFileCheck(file)
        : SKIPPED_FILE,
    readHits: check.readHits,
  };
};

const mapReturnedToPreparedPiece = (request: {
  readonly returned: unknown;
  readonly selected: SelectedWalkerBinding;
  readonly bindings: readonly CheckBinding[];
  readonly testFiles: TestFiles;
}): PreparedWalkerPieceResult => {
  const { pieceRoot, scope, typeNeed } = request.selected.binding;
  const returned = preparedMembersSchema.safeParse(request.returned);
  const [onOldNames] = createOldNamesFailures({
    pieceRoot,
    members: returned.success ? returned.data.value : undefined,
    contract: "prepared-check",
  });
  if (onOldNames !== undefined) return onOldNames;
  const parsed = readPieceAnswer({
    pieceRoot,
    contract: "prepared-check",
    schema: walkerPreparationResultSchema,
    answer: request.returned,
  });
  if (parsed.outcome === "failed") return parsed;
  if (parsed.value.outcome === "failed") return parsed.value;
  return {
    outcome: "ok",
    value: {
      ...(typeNeed === undefined ? {} : { typeNeed }),
      modulePath: request.selected.modulePath,
      bindings: request.bindings,
      check: createScopedCheck({
        check: parsed.value.value,
        scope,
        testFiles: request.testFiles,
      }),
    },
  };
};

const mapLoadedModuleToPreparedPiece = (request: {
  readonly loaded: ModuleLoad;
  readonly selected: SelectedWalkerBinding;
  readonly bindings: readonly CheckBinding[];
  readonly repository: WalkerRepository;
  readonly syntaxApi: SyntaxApi;
  readonly mapBindingsToConventions: MapBindingsToConventions;
}): PreparedWalkerPieceResult => {
  if (request.loaded.outcome === "failed") {
    return createPieceInvalidFailure({
      pieceRoot: request.selected.binding.pieceRoot,
      fault: {
        kind: "piece-module-unloadable",
        path: request.loaded.error.path,
        detail: request.loaded.error.detail,
      },
    });
  }
  const pieceRoot = request.selected.binding.pieceRoot;
  if (oldEntryModuleSchema.safeParse(request.loaded.value).success) {
    return { outcome: "failed", error: { kind: "pieces-on-old-entry", pieceRoots: [pieceRoot] } };
  }
  const loaded = moduleMembersSchema.safeParse(request.loaded.value);
  const [onOldNames] = createOldNamesFailures({
    pieceRoot,
    members: loaded.success ? loaded.data.check : undefined,
    contract: "module-check",
  });
  if (onOldNames !== undefined) return onOldNames;
  const parsed = readPieceAnswer({
    pieceRoot,
    contract: "module-check",
    schema: registeredWalkerPieceModuleSchema,
    answer: request.loaded.value,
  });
  if (parsed.outcome === "failed") return parsed;
  try {
    return mapReturnedToPreparedPiece({
      returned: parsed.value.check.createPreparedCheck({
        bindings: request.bindings,
        repository: request.repository,
        syntaxApi: request.syntaxApi,
        ...request.mapBindingsToConventions({ bindings: request.bindings }),
      }),
      selected: request.selected,
      bindings: request.bindings,
      testFiles: request.repository.testFiles,
    });
  } catch (thrown) {
    return createPieceThrewFailure({ pieceRoot, thrown });
  }
};

const loadModule = (request: {
  readonly group: ImplementationGroup;
  readonly preparation: PrepareWalkerPiecesRequest;
}): Promise<PreparedWalkerPieceResult> => {
  const { selected, bindings } = request.group;
  return request.preparation.modules.load({ path: selected.modulePath }).then((loaded) =>
    mapLoadedModuleToPreparedPiece({
      loaded,
      selected,
      bindings,
      repository: request.preparation.repository,
      syntaxApi: request.preparation.syntaxApi,
      mapBindingsToConventions: request.preparation.mapBindingsToConventions,
    }),
  );
};

const collectPreparations = (request: {
  readonly preparations: readonly PreparedWalkerPieceResult[];
}): PrepareWalkerPiecesResult => {
  const pieces = request.preparations.flatMap((preparation) =>
    preparation.outcome === "failed" && preparation.error.kind === "pieces-on-old-names"
      ? preparation.error.pieces
      : [],
  );
  if (pieces.length > 0) return createPiecesOnOldNamesFailure({ pieces });
  const pieceRoots = request.preparations.flatMap((preparation) =>
    preparation.outcome === "failed" && preparation.error.kind === "pieces-on-old-entry"
      ? preparation.error.pieceRoots
      : [],
  );
  if (pieceRoots.length > 0) {
    return { outcome: "failed", error: { kind: "pieces-on-old-entry", pieceRoots } };
  }
  return request.preparations.reduce<PrepareWalkerPiecesResult>(
    (gathered, next) => {
      if (gathered.outcome === "failed") return gathered;
      if (next.outcome === "failed") return next;
      return { outcome: "ok", value: [...gathered.value, next.value] };
    },
    { outcome: "ok", value: [] },
  );
};

export const mapPieceToRoot = (piece: PreparedWalkerPiece): string =>
  piece.bindings[0]?.pieceRoot ?? piece.modulePath;

export const prepareWalkerPieces = (
  request: PrepareWalkerPiecesRequest,
): Promise<PrepareWalkerPiecesResult> =>
  Promise.all(
    createImplementationGroups(request).map((group) => loadModule({ group, preparation: request })),
  ).then((preparations) => collectPreparations({ preparations }));
