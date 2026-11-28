import { z } from "zod";

import type { NamedEngineRunRequest } from "../../../../../application/ports/engine/engine-run.ts";
import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import { failureDetailOf } from "../../../../../domain/failure-detail.ts";
import { gatheredOutcomes, listedOutcome } from "../../../../../domain/gathered-outcomes.ts";
import { isAbsolutePath } from "../../../../../domain/repository/absolute-path.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import { isRepoPath } from "../../../../../domain/repository/repo-path.ts";
import type { Result } from "../../../../../domain/result.ts";
import type {
  CheckHit,
  CheckMeasurement,
  CheckNativeException,
} from "../../../../../domain/runner/check-observations.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import { createDefaultPathPort } from "../../../../node/path-port.ts";
import type {
  ConfiguredOxlintResult,
  runConfiguredOxlint,
} from "../toolchain/configured-oxlint.ts";
import { mapDisabledChecks } from "./inline.ts";
import type { ProjectionRule } from "./oxlint-projection.ts";
import type { PlannedProjection } from "./project.ts";

const path = createDefaultPathPort({});
const SUPPRESSIONS_FILE = "oxlint-suppressions.json";
const suppressionCounts = z.record(
  z.string(),
  z.record(z.string(), z.object({ count: z.number().int().nonnegative().default(0) })),
);

type SuppressionCounts = z.output<typeof suppressionCounts>;

type ScopeState = "current" | "missing" | "out-of-date" | "not-included" | "unconfigured";

export type ScopeObservation = {
  readonly state: ScopeState;
  readonly file: RepoPath;
  readonly hits: readonly CheckHit[];
  readonly measured: readonly CheckMeasurement[];
  readonly nativeExceptions: readonly CheckNativeException[];
};

type ScopeRequest = Pick<NamedEngineRunRequest, "repoRoot"> & {
  readonly scope: PlannedProjection;
  readonly rules: readonly ProjectionRule[];
  readonly fileText: Pick<FileTextPort, "read" | "exists">;
  readonly resolveCli: () => Result<string, RunnerFailure>;
  readonly disableConfiguration: string;
  readonly configured: typeof runConfiguredOxlint;
};

const emptyObservation = (
  request: ScopeRequest,
  state: ScopeState,
): Result<ScopeObservation, RunnerFailure> => ({
  outcome: "ok",
  value: { state, file: request.scope.file, hits: [], measured: [], nativeExceptions: [] },
});

type ScopeSource = {
  readonly file: RepoPath;
  readonly fileName: string;
  readonly source: string;
};

const readSource = (
  request: ScopeRequest & { readonly file: RepoPath },
): Result<ScopeSource, RunnerFailure> => {
  const read = request.fileText.read({
    path: path.join({ segments: [request.repoRoot, request.file] }),
  });
  return read.outcome === "failed"
    ? {
        outcome: "failed",
        error: { kind: "tool-failed", detail: `${request.file}: ${read.error.detail}` },
      }
    : {
        outcome: "ok",
        value: {
          file: request.file,
          fileName:
            request.scope.folder === ""
              ? request.file
              : request.file.slice(request.scope.folder.length + 1),
          source: read.value,
        },
      };
};

const readSuppressions = (
  request: ScopeRequest & { readonly location: RepoPath; readonly linted: readonly string[] },
): Result<SuppressionCounts, RunnerFailure> => {
  if (request.linted.length === 0) return { outcome: "ok", value: {} };
  const file = path.join({ segments: [request.repoRoot, request.location] });
  if (request.fileText.exists({ path: file }) === "absent") return { outcome: "ok", value: {} };
  const read = request.fileText.read({ path: file });
  if (read.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "file-unreadable", file: request.location, detail: read.error.detail },
    };
  }
  try {
    return { outcome: "ok", value: suppressionCounts.parse(JSON.parse(read.value)) };
  } catch (thrown) {
    return {
      outcome: "failed",
      error: { kind: "tool-failed", detail: `${request.location}: ${failureDetailOf({ thrown })}` },
    };
  }
};

const mapScopeObservations = (
  request: ScopeRequest & {
    readonly sources: readonly ScopeSource[];
    readonly observed: Extract<ConfiguredOxlintResult, { readonly state: "included" }>;
    readonly location: RepoPath;
    readonly suppressions: SuppressionCounts;
  },
): ScopeObservation => {
  const { scope, rules, sources, observed } = request;
  const linted = new Set(observed.linted);
  const checks = rules.map(({ binding, rule }) => ({
    check: binding.address,
    suppressionKey: rule.id.replace(/^eslint\//u, ""),
  }));
  const byRule = Map.groupBy(rules, ({ rule }) => rule.id);
  const byFileName = new Map(sources.map((source) => [source.fileName, source.file]));
  const measured: CheckMeasurement[] = [];
  const exceptions: CheckNativeException[] = [];
  sources.forEach(({ file, fileName }) => {
    const included = linted.has(fileName);
    const counts = request.suppressions[fileName];
    checks.forEach(({ check, suppressionKey }) => {
      if (!included) exceptions.push({ kind: "ignore", file, check });
      else if ((counts?.[suppressionKey]?.count ?? 0) > 0) {
        exceptions.push({ kind: "suppression-entry", file, check, location: request.location });
      } else measured.push({ file, check });
    });
  });
  return {
    state: "current",
    file: scope.file,
    hits: observed.sites.flatMap(({ rule, index, line, column }) => {
      const { file, source } = sources[index];
      const snippet = source.split(/\r\n|[\n\r\u2028\u2029]/u)[line - 1]?.trim() ?? "";
      return (byRule.get(rule) ?? []).map(({ binding }) => ({
        check: binding.address,
        file,
        anchor: { line, column },
        snippet,
      }));
    }),
    measured,
    nativeExceptions: [
      ...observed.disables.flatMap(({ fileName, line, text }) => {
        const file = byFileName.get(fileName);
        if (file === undefined)
          throw new Error(`Oxlint reported a disable in an unrequested file: ${fileName}`);
        return mapDisabledChecks({ file, line, text, rules });
      }),
      ...exceptions,
    ],
  };
};

const observeIncluded = (
  request: ScopeRequest & { readonly config: RepoPath },
): Result<ScopeObservation, RunnerFailure> => {
  const { scope, rules } = request;
  const read = gatheredOutcomes({
    outcomes: scope.files.map((file) =>
      listedOutcome({ outcome: readSource({ ...request, file }) }),
    ),
  });
  if (read.outcome === "failed") return read;
  const toolchain = request.resolveCli();
  if (toolchain.outcome === "failed") return toolchain;
  const folder = path.join({ segments: [request.repoRoot, scope.folder] });
  if (!isAbsolutePath(folder)) {
    return {
      outcome: "failed",
      error: { kind: "tool-failed", detail: `Expected an absolute path: ${folder}` },
    };
  }
  const observed = request.configured({
    cli: toolchain.value,
    disableConfiguration: request.disableConfiguration,
    repoRoot: request.repoRoot,
    folder,
    config: request.config.slice(request.config.lastIndexOf("/") + 1),
    projection: scope.file.slice(scope.file.lastIndexOf("/") + 1),
    rules: rules.map(({ rule }) => rule),
    sources: read.value,
  });
  if (observed.outcome === "failed") return observed;
  if (observed.value.state === "not-included") return emptyObservation(request, "not-included");
  const location = scope.folder === "" ? SUPPRESSIONS_FILE : `${scope.folder}/${SUPPRESSIONS_FILE}`;
  if (!isRepoPath(location)) {
    return {
      outcome: "failed",
      error: { kind: "tool-failed", detail: `Invalid path: ${location}` },
    };
  }
  const suppressions = readSuppressions({ ...request, location, linted: observed.value.linted });
  if (suppressions.outcome === "failed") return suppressions;
  return {
    outcome: "ok",
    value: mapScopeObservations({
      ...request,
      sources: read.value,
      observed: observed.value,
      location,
      suppressions: suppressions.value,
    }),
  };
};

export const observeProjection = (
  request: ScopeRequest,
): Result<ScopeObservation, RunnerFailure> => {
  const { scope } = request;
  if (scope.config === undefined) return emptyObservation(request, "unconfigured");
  const projection = request.fileText.read({
    path: path.join({ segments: [request.repoRoot, scope.file] }),
  });
  if (projection.outcome === "failed") return emptyObservation(request, "missing");
  if (projection.value !== scope.generated.text) return emptyObservation(request, "out-of-date");
  if (scope.files.length === 0) return emptyObservation(request, "current");
  return observeIncluded({ ...request, config: scope.config });
};
