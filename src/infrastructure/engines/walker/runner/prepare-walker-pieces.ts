import { z } from "zod";

import type {
  ModuleLoad,
  ModuleLoaderPort,
} from "../../../../application/ports/host/module-loader-port.ts";
import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../domain/result.ts";
import type { CheckBinding } from "../../../../domain/runner/check-binding.ts";
import type { PieceOnOldNames, RunnerFailure } from "../../../../domain/runner/runner-failure.ts";
import type { GeneratedFiles, Layer } from "../../../../domain/settings/conventions.ts";
import { runnerResultSchema } from "../../protocol/runner-module/runner-result-schema.ts";
import type { WalkerFile, WalkerRepository } from "./pieces/walker-piece.ts";
import type { SyntaxApi } from "./toolchain/typescript-parse.ts";
import { mapMembersToRenamed, type WalkerContractMember } from "./walker-contract-renames.ts";

export type SelectedWalkerBinding = {
  readonly modulePath: string;
  readonly binding: CheckBinding;
};

export type LoadedPreparedWalkerCheck = {
  readonly createFileCheck: (request: WalkerFile) => unknown;
  readonly readHits: () => unknown;
};

export type PreparedWalkerPiece = {
  readonly modulePath: string;
  readonly bindings: readonly CheckBinding[];
  readonly check: LoadedPreparedWalkerCheck;
};

export type PieceConventions = {
  readonly layers?: readonly Layer[];
  readonly uncheckedFiles?: readonly RepoPath[];
  readonly generated?: readonly GeneratedFiles[];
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

type PreparationFailure =
  | RunnerFailure
  | { readonly kind: "on-old-names"; readonly piece: PieceOnOldNames };

type PreparedWalkerPieceResult = Result<PreparedWalkerPiece, PreparationFailure>;

const preparationCallSchema = z.function({
  input: [z.unknown()],
  output: z.unknown(),
});

const registeredWalkerPieceModuleSchema = z.object({
  check: z.object({ createCheck: preparationCallSchema }),
});

const moduleMembersSchema = z.object({ check: z.unknown() });

const preparedMembersSchema = z.object({ value: z.unknown() });

const loadedPreparedWalkerCheckSchema = z.object({
  createFileCheck: z.function({ input: [z.unknown()], output: z.unknown() }),
  readHits: z.function({ input: [], output: z.unknown() }),
});

const walkerPreparationResultSchema = runnerResultSchema({
  value: loadedPreparedWalkerCheckSchema,
});

const createPieceInvalidFailure = (request: {
  readonly pieceRoot: string;
  readonly detail: string;
}): { readonly outcome: "failed"; readonly error: RunnerFailure } => ({
  outcome: "failed",
  error: {
    kind: "piece-invalid",
    pieceRoot: request.pieceRoot,
    detail: request.detail,
  },
});

const createMemberFailure = (request: {
  readonly pieceRoot: string;
  readonly detail: string;
  readonly members: unknown;
  readonly contract: WalkerContractMember;
}): { readonly outcome: "failed"; readonly error: PreparationFailure } => {
  const renamed = mapMembersToRenamed(request);
  return renamed.length === 0
    ? createPieceInvalidFailure(request)
    : {
        outcome: "failed",
        error: { kind: "on-old-names", piece: { pieceRoot: request.pieceRoot, renamed } },
      };
};

type ImplementationGroup = {
  readonly selected: SelectedWalkerBinding;
  readonly bindings: readonly CheckBinding[];
};

const createImplementationGroups = (request: {
  readonly selected: readonly SelectedWalkerBinding[];
}): readonly ImplementationGroup[] =>
  request.selected
    .filter(
      (selected, index) =>
        request.selected.findIndex((earlier) => earlier.modulePath === selected.modulePath) ===
        index,
    )
    .map((selected) => ({
      selected,
      bindings: request.selected
        .filter((member) => member.modulePath === selected.modulePath)
        .map((member) => member.binding),
    }));

export const createConventionsByReaders =
  (options: {
    readonly layers: readonly Layer[];
    readonly uncheckedFiles: readonly RepoPath[];
    readonly generated: readonly GeneratedFiles[];
  }): MapBindingsToConventions =>
  ({ bindings }) => {
    const read = new Set(bindings.flatMap((binding) => binding.conventions ?? []));
    return {
      ...(read.has("layers")
        ? { layers: options.layers, uncheckedFiles: options.uncheckedFiles }
        : {}),
      ...(read.has("generated") ? { generated: options.generated } : {}),
    };
  };

const mapReturnedToPreparedPiece = (request: {
  readonly returned: unknown;
  readonly selected: SelectedWalkerBinding;
  readonly bindings: readonly CheckBinding[];
}): PreparedWalkerPieceResult => {
  const parsed = walkerPreparationResultSchema.safeParse(request.returned);
  if (!parsed.success) {
    const returned = preparedMembersSchema.safeParse(request.returned);
    return createMemberFailure({
      pieceRoot: request.selected.binding.pieceRoot,
      detail: parsed.error.message,
      members: returned.success ? returned.data.value : undefined,
      contract: "prepared-check",
    });
  }
  if (parsed.data.outcome === "failed") {
    return parsed.data;
  }
  return {
    outcome: "ok",
    value: {
      modulePath: request.selected.modulePath,
      bindings: request.bindings,
      check: parsed.data.value,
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
      detail: request.loaded.error.detail,
    });
  }
  const parsed = registeredWalkerPieceModuleSchema.safeParse(request.loaded.value);
  if (!parsed.success) {
    const loaded = moduleMembersSchema.safeParse(request.loaded.value);
    return createMemberFailure({
      pieceRoot: request.selected.binding.pieceRoot,
      detail: parsed.error.message,
      members: loaded.success ? loaded.data.check : undefined,
      contract: "module-check",
    });
  }
  try {
    return mapReturnedToPreparedPiece({
      returned: parsed.data.check.createCheck({
        bindings: request.bindings,
        repository: request.repository,
        syntaxApi: request.syntaxApi,
        ...request.mapBindingsToConventions({ bindings: request.bindings }),
      }),
      selected: request.selected,
      bindings: request.bindings,
    });
  } catch (thrown) {
    return createPieceInvalidFailure({
      pieceRoot: request.selected.binding.pieceRoot,
      detail: thrown instanceof Error ? thrown.message : String(thrown),
    });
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
    preparation.outcome === "failed" && preparation.error.kind === "on-old-names"
      ? [preparation.error.piece]
      : [],
  );
  if (pieces.length > 0) {
    return { outcome: "failed", error: { kind: "pieces-on-old-names", pieces } };
  }
  return request.preparations.reduce<PrepareWalkerPiecesResult>(
    (gathered, next) => {
      if (gathered.outcome === "failed") {
        return gathered;
      }
      if (next.outcome === "failed" && next.error.kind !== "on-old-names") {
        return { outcome: "failed", error: next.error };
      }
      return next.outcome === "ok"
        ? { outcome: "ok", value: [...gathered.value, next.value] }
        : gathered;
    },
    { outcome: "ok", value: [] },
  );
};

export const prepareWalkerPieces = (
  request: PrepareWalkerPiecesRequest,
): Promise<PrepareWalkerPiecesResult> =>
  Promise.all(
    createImplementationGroups(request).map((group) => loadModule({ group, preparation: request })),
  ).then((preparations) => collectPreparations({ preparations }));
