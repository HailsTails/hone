import { mapTextToPattern } from "../../../domain/pattern-text.ts";
import type { VersionOneProjectionFailure } from "../../../domain/report/upgrade/version-one-read-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { isAbsolutePath } from "../../../domain/repository/absolute-path.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { ProofEffects } from "../../ports/upgrade/proof-effect.ts";
import type { ProofRefusal } from "../../ports/upgrade/proof-outcome.ts";
import type { VersionTwoImports } from "../../ports/upgrade/version-one-projection-port.ts";
import {
  type PlannedFile,
  type ProofQueries,
  type ProofWrites,
  restoredAfterRefusal,
  writtenProofFiles,
} from "../proof-writes/proof-writes.ts";
import { teamConfigsOf } from "../proof/team-config-finder.ts";

const VERSION_ONE_ESLINT_PROJECTION = /(?:^|\/)disciplines\.eslint\.mjs$/;

export type VersionOneImportsMapping = (request: {
  readonly file: RepoPath;
  readonly text: string;
}) => Promise<Result<VersionTwoImports, VersionOneProjectionFailure>>;

export type ProjectionPatchRequest = {
  readonly mapImports: VersionOneImportsMapping;
  readonly queries: ProofQueries;
  readonly effects: ProofEffects;
  readonly repoRoot: AbsolutePath;
  readonly trackedPaths: readonly RepoPath[];
};

const createNamespaceNamingPattern = (request: { readonly namespace: string }): RegExp => {
  const namespace = mapTextToPattern(request.namespace);
  return new RegExp(`["'\`]${namespace}(?:/|["'\`]\\s*:)|(?<![\\w$\\-"'\`])${namespace}\\s*:`);
};

const findDroppedNamespaceNaming = (
  request: ProjectionPatchRequest & {
    readonly file: RepoPath;
    readonly droppedNamespaces: readonly string[];
  },
): Result<"none-named", ProofRefusal> => {
  if (request.droppedNamespaces.length === 0) {
    return { outcome: "ok", value: "none-named" };
  }
  const configs = teamConfigsOf({
    repoRoot: request.repoRoot,
    fileText: request.queries.fileText,
    path: request.queries.path,
    trackedPaths: request.trackedPaths,
    projections: [request.file],
  });
  if (configs.outcome === "failed") {
    return {
      outcome: "failed",
      error: {
        kind: "plan-refused",
        refusal: { kind: "team-config-refused", refusal: configs.error },
        unrestored: [],
        removedByVersionOne: [],
      },
    };
  }
  const teamConfigs = configs.value.flatMap((projection) => projection.teamConfigs);
  const named = request.droppedNamespaces.flatMap((namespace) => {
    const pattern = createNamespaceNamingPattern({ namespace });
    const naming = teamConfigs.find((config) => pattern.test(config.text));
    return naming === undefined ? [] : [{ namespace, naming: naming.file }];
  });
  const [first] = named;
  return first === undefined
    ? { outcome: "ok", value: "none-named" }
    : {
        outcome: "failed",
        error: {
          kind: "dropped-namespace-named",
          projection: request.file,
          namespace: first.namespace,
          file: first.naming,
          unrestored: [],
          removedByVersionOne: [],
        },
      };
};

const createPlannedPatch = async (
  request: ProjectionPatchRequest & { readonly file: RepoPath },
): Promise<Result<readonly PlannedFile[], ProofRefusal>> => {
  const path = request.queries.path.join({ segments: [request.repoRoot, request.file] });
  if (!isAbsolutePath(path)) {
    return {
      outcome: "failed",
      error: {
        kind: "unplaceable-path",
        file: request.file,
        unrestored: [],
        removedByVersionOne: [],
      },
    };
  }
  if (request.queries.fileText.exists({ path }) === "absent") {
    return { outcome: "ok", value: [] };
  }
  const read = request.queries.fileText.read({ path });
  if (read.outcome === "failed") {
    return {
      outcome: "failed",
      error: {
        kind: "plan-refused",
        refusal: {
          kind: "team-config-refused",
          refusal: {
            kind: "config-candidate-unreadable",
            file: request.file,
            detail: read.error.detail,
          },
        },
        unrestored: [],
        removedByVersionOne: [],
      },
    };
  }
  const mapped = await request.mapImports({ file: request.file, text: read.value });
  if (mapped.outcome === "failed") {
    return {
      outcome: "failed",
      error: {
        kind: "version-one-imports-unmapped",
        file: request.file,
        failure: mapped.error,
        unrestored: [],
        removedByVersionOne: [],
      },
    };
  }
  const naming = findDroppedNamespaceNaming({
    ...request,
    droppedNamespaces: mapped.value.droppedNamespaces,
  });
  if (naming.outcome === "failed") {
    return naming;
  }
  const { text } = mapped.value;
  return { outcome: "ok", value: text === read.value ? [] : [{ path, text }] };
};

const plannedPatchesOf = async (
  request: ProjectionPatchRequest,
): Promise<Result<readonly PlannedFile[], ProofRefusal>> => {
  const planned = await Promise.all(
    request.trackedPaths
      .filter((file) => VERSION_ONE_ESLINT_PROJECTION.test(file))
      .map((file) => createPlannedPatch({ ...request, file })),
  );
  const refused = planned.find((each) => each.outcome === "failed");
  return (
    refused ?? {
      outcome: "ok",
      value: planned.flatMap((each) => (each.outcome === "ok" ? each.value : [])),
    }
  );
};

export const patchedProjectionsOf = async (
  request: ProjectionPatchRequest,
): Promise<Result<ProofWrites, ProofRefusal>> => {
  const planned = await plannedPatchesOf(request);
  if (planned.outcome === "failed") {
    return planned;
  }
  const written = writtenProofFiles({
    queries: request.queries,
    effects: request.effects,
    files: [],
    replacements: planned.value,
  });
  return written.outcome === "failed"
    ? {
        outcome: "failed",
        error: { kind: "write-refused", ...written.error, removedByVersionOne: [] },
      }
    : written;
};

const filesVersionOneRemoved = (request: {
  readonly queries: Pick<ProofQueries, "path">;
  readonly repoRoot: AbsolutePath;
  readonly refusal: ProofRefusal;
}): readonly AbsolutePath[] => {
  const { refusal } = request;
  const files = "removedByVersionOne" in refusal ? refusal.removedByVersionOne : [];
  return files.flatMap((file) => {
    const path = request.queries.path.join({ segments: [request.repoRoot, file] });
    return isAbsolutePath(path) ? [path] : [];
  });
};

export const restoredOriginalProjections = (request: {
  readonly queries: Pick<ProofQueries, "path">;
  readonly effects: Pick<ProofEffects, "undo">;
  readonly repoRoot: AbsolutePath;
  readonly writes: ProofWrites;
  readonly refusal: ProofRefusal;
}): ProofRefusal => {
  const removed = filesVersionOneRemoved(request);
  return restoredAfterRefusal({
    effects: request.effects,
    writes: request.writes.filter((write) => !removed.includes(write.path)),
    refusal: request.refusal,
  });
};
