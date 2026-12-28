import { z } from "zod";

import type {
  ModuleLoad,
  ModuleLoaderPort,
} from "../../../../application/ports/host/module-loader-port.ts";
import type { FieldPath, FieldRefusal } from "../../../../domain/json-values/field-refused.ts";
import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../domain/result.ts";
import type { CheckScope } from "../../../../domain/rule-set/authored-rule-set-types.ts";
import type { CheckBinding } from "../../../../domain/runner/check-binding.ts";
import type { RunnerFailure } from "../../../../domain/runner/runner-failure.ts";
import type { TypeNeed } from "../../../../domain/runner/type-need.ts";
import type { WalkerContract } from "../../../../domain/runner/walker-piece-fault.ts";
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

export type LoadedPerFileCheck = {
  readonly createFileCheck: (request: WalkerFile) => unknown;
};

export type LoadedWholeRunCheck = LoadedPerFileCheck & {
  readonly readHits: () => unknown;
};

export type LoadedPreparedWalkerCheck = LoadedPerFileCheck | LoadedWholeRunCheck;

type PieceJudges = "per-file" | "whole-run";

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

const wholeRunModuleSchema = z.object({
  check: z.object({ createPreparedCheck: preparationCallSchema }),
});

const perFileModuleSchema = z.object({
  check: z.object({ createPerFileCheck: preparationCallSchema }),
});

const declaredMemberSchema = z.unknown().refine((member) => member !== undefined);

const perFileDeclarationSchema = z.object({
  check: z.object({ createPerFileCheck: declaredMemberSchema }),
});

const wholeRunDeclarationSchema = z.object({
  check: z.object({ createPreparedCheck: declaredMemberSchema }),
});

const finishingHitsDeclarationSchema = z.object({
  value: z.object({ readHits: declaredMemberSchema }),
});

type RegisteredCheck =
  | z.output<typeof wholeRunModuleSchema>["check"]
  | z.output<typeof perFileModuleSchema>["check"];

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

const perFilePreparationResultSchema = createPieceResultSchema({
  value: z.object({
    createFileCheck: z.function({ input: [z.unknown()], output: z.unknown() }),
  }),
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
  }): MapBindingsToConventions =>
  ({ bindings }) => {
    const read = new Set(bindings.flatMap((binding) => binding.conventions ?? []));
    return {
      uncheckedFiles: options.uncheckedFiles,
      ...(read.has("layers") ? { layers: options.layers } : {}),
      ...(read.has("generated") ? { generated: options.generated } : {}),
      ...(read.has("fixtures") ? { fixtures: options.fixtures } : {}),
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
    ...check,
    createFileCheck: (file) =>
      mapFileToCheckScopes({ file: file.file, testFiles }).includes(scope)
        ? check.createFileCheck(file)
        : SKIPPED_FILE,
  };
};

const createRefusedMemberFailure = (request: {
  readonly pieceRoot: string;
  readonly contract: WalkerContract;
  readonly path: FieldPath;
  readonly refusal: FieldRefusal;
}): Result<never, RunnerFailure> =>
  createPieceInvalidFailure({
    pieceRoot: request.pieceRoot,
    fault: {
      kind: "walker-answer-refused",
      contract: request.contract,
      fields: [{ kind: "field-refused", path: request.path, refusal: request.refusal }],
    },
  });

const readDeclaredJudges = (request: {
  readonly pieceRoot: string;
  readonly typeNeed: TypeNeed | undefined;
  readonly module: unknown;
}): Result<PieceJudges, RunnerFailure> => {
  const { pieceRoot, typeNeed, module } = request;
  if (!perFileDeclarationSchema.safeParse(module).success) {
    return { outcome: "ok", value: "whole-run" };
  }
  if (wholeRunDeclarationSchema.safeParse(module).success) {
    return createRefusedMemberFailure({
      pieceRoot,
      contract: "module-check",
      path: ["check", "createPreparedCheck"],
      refusal: { kind: "key-not-allowed" },
    });
  }
  if (typeNeed === "needs-types") {
    return createRefusedMemberFailure({
      pieceRoot,
      contract: "module-check",
      path: ["check", "createPerFileCheck"],
      refusal: { kind: "left-out-when-types-read" },
    });
  }
  return { outcome: "ok", value: "per-file" };
};

const readPreparedCheck = (request: {
  readonly judges: PieceJudges;
  readonly pieceRoot: string;
  readonly returned: unknown;
}): Result<Result<LoadedPreparedWalkerCheck, RunnerFailure>, RunnerFailure> => {
  const { judges, pieceRoot, returned } = request;
  if (judges === "whole-run") {
    return readPieceAnswer({
      pieceRoot,
      contract: "prepared-check",
      schema: walkerPreparationResultSchema,
      answer: returned,
    });
  }
  if (finishingHitsDeclarationSchema.safeParse(returned).success) {
    return createRefusedMemberFailure({
      pieceRoot,
      contract: "per-file-check",
      path: ["value", "readHits"],
      refusal: { kind: "key-not-allowed" },
    });
  }
  return readPieceAnswer({
    pieceRoot,
    contract: "per-file-check",
    schema: perFilePreparationResultSchema,
    answer: returned,
  });
};

const mapReturnedToPreparedPiece = (request: {
  readonly judges: PieceJudges;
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
  const parsed = readPreparedCheck({
    judges: request.judges,
    pieceRoot,
    returned: request.returned,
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

const callPreparation = (request: {
  readonly check: RegisteredCheck;
  readonly bindings: readonly CheckBinding[];
  readonly repository: WalkerRepository;
  readonly syntaxApi: SyntaxApi;
  readonly conventions: PieceConventions;
}): { readonly judges: PieceJudges; readonly returned: unknown } => {
  const { check, bindings, repository, syntaxApi, conventions } = request;
  if ("createPreparedCheck" in check) {
    return {
      judges: "whole-run",
      returned: check.createPreparedCheck({ bindings, repository, syntaxApi, ...conventions }),
    };
  }
  return {
    judges: "per-file",
    returned: check.createPerFileCheck({
      bindings,
      syntaxApi,
      testFiles: repository.testFiles,
      ...(conventions.layers === undefined ? {} : { layers: conventions.layers }),
      ...(conventions.generated === undefined ? {} : { generated: conventions.generated }),
      ...(conventions.fixtures === undefined ? {} : { fixtures: conventions.fixtures }),
    }),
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
  const judges = readDeclaredJudges({
    pieceRoot,
    typeNeed: request.selected.binding.typeNeed,
    module: request.loaded.value,
  });
  if (judges.outcome === "failed") return judges;
  const parsed =
    judges.value === "per-file"
      ? readPieceAnswer({
          pieceRoot,
          contract: "module-check",
          schema: perFileModuleSchema,
          answer: request.loaded.value,
        })
      : readPieceAnswer({
          pieceRoot,
          contract: "module-check",
          schema: wholeRunModuleSchema,
          answer: request.loaded.value,
        });
  if (parsed.outcome === "failed") return parsed;
  try {
    return mapReturnedToPreparedPiece({
      ...callPreparation({
        check: parsed.value.check,
        bindings: request.bindings,
        repository: request.repository,
        syntaxApi: request.syntaxApi,
        conventions: request.mapBindingsToConventions({ bindings: request.bindings }),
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
