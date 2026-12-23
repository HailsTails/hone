import { z } from "zod";

import { failureDetailOf } from "../../../../../domain/failure-detail.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import {
  createToolFailure,
  type RunnerFailure,
} from "../../../../../domain/runner/runner-failure.ts";
import type { ReadonlyJsonValue } from "../../../../../domain/settings/json-values/json-value.ts";
import { createDefaultFileTextPort } from "../../../../node/file-system/file-system-port.ts";
import { runInTemporaryDirectory } from "../../../../node/file-system/temporary-directory-port.ts";
import { createDefaultPathPort } from "../../../../node/path-port.ts";
import { mapTemporaryDirectoryFailureToText } from "../../../../printed-report/temporary-directory-failure-text.ts";
import { mapToShortRuleId, type SelectedOxlintRule } from "../selected-rule.ts";
import { createMeasurementConfiguration } from "./measurement-configuration.ts";
import {
  createOxlintProcessPrefix,
  measurePosixOxlintArgument,
  measureWindowsOxlintArgument,
  measureWindowsOxlintPrefix,
  readOxlintLaunchPlatform,
  runOxlintCommand,
} from "./oxlint-command.ts";
import {
  mapDiagnosticsToSites,
  readOxlintDiagnostics,
  readOxlintJson,
  type OxlintSite,
} from "./oxlint-diagnostics.ts";
import {
  disableInspection,
  findDisableMarker,
  OXLINT_DIRECTIVE_OPTIONS,
  type DisableDirective,
} from "./oxlint-directives.ts";

const configSchema = z.object({
  jsPlugins: z
    .array(z.union([z.string(), z.object({ name: z.string(), specifier: z.string() })]))
    .nullish()
    .transform((plugins) => plugins ?? []),
  overrides: z
    .array(
      z.object({
        files: z.array(z.string()),
        excludeFiles: z
          .array(z.string())
          .nullish()
          .transform((excluded) => excluded ?? []),
        rules: z
          .record(z.string(), z.json())
          .nullish()
          .transform((rules) => rules ?? {}),
      }),
    )
    .nullish()
    .transform((overrides) => overrides ?? []),
});

type EffectiveConfig = z.output<typeof configSchema>;

const path = createDefaultPathPort({});
const text = createDefaultFileTextPort({});

export const mapPrintedTextToConfig = (request: {
  readonly printed: string;
}): Result<EffectiveConfig, RunnerFailure> => {
  const document = readOxlintJson({
    text: request.printed,
    absent: "Oxlint printed no configuration",
  });
  if (document.outcome === "failed") return document;
  const parsed = configSchema.safeParse(document.value);
  return parsed.success
    ? { outcome: "ok", value: parsed.data }
    : createToolFailure({ detail: parsed.error.message });
};

const printConfiguration = (request: {
  readonly cli: string;
  readonly folder: AbsolutePath;
  readonly config: string;
}): Result<EffectiveConfig, RunnerFailure> => {
  const printed = runOxlintCommand({
    ...request,
    arguments: ["--config", request.config, "--print-config"],
  });
  return printed.outcome === "failed"
    ? printed
    : mapPrintedTextToConfig({ printed: printed.value });
};

const selectRules = (request: {
  readonly rules: Readonly<Record<string, ReadonlyJsonValue>>;
  readonly ids: ReadonlySet<string>;
}) =>
  Object.fromEntries(
    Object.entries(request.rules)
      .filter(([id]) => request.ids.has(id))
      .toSorted(([left], [right]) => left.localeCompare(right, "en")),
  );

export const readEffectiveChecks = (request: {
  readonly config: EffectiveConfig;
  readonly ids: ReadonlySet<string>;
  readonly namespaces: ReadonlySet<string>;
}) => ({
  plugins: request.config.jsPlugins
    .filter((plugin) => typeof plugin !== "string")
    .filter(({ name }) => request.namespaces.has(name))
    .toSorted((left, right) => left.name.localeCompare(right.name, "en")),
  overrides: request.config.overrides.flatMap(({ files, excludeFiles, rules }) => {
    const selected = selectRules({ rules, ids: request.ids });
    return Object.keys(selected).length === 0 ? [] : [{ files, excludeFiles, rules: selected }];
  }),
});

export type OxlintOverride = {
  readonly files: readonly string[];
  readonly rules: readonly string[];
};

type ProjectionState =
  | { readonly state: "not-included"; readonly overriding: OxlintOverride | undefined }
  | { readonly state: "with-off-switches" }
  | { readonly state: "included" };

type SelectedOverride = {
  readonly files: readonly string[];
  readonly rules: Readonly<Record<string, ReadonlyJsonValue>>;
};

const findOverridingAfterProjection = (request: {
  readonly configured: readonly SelectedOverride[];
  readonly required: readonly SelectedOverride[];
}): OxlintOverride | undefined => {
  const required = request.required.map((override) => JSON.stringify(override));
  const configured = request.configured.map((override) => JSON.stringify(override));
  const start = configured.lastIndexOf(required[0] ?? "");
  if (start === -1) return undefined;
  const offset = configured
    .slice(start)
    .findIndex((override, index) => override !== required[index]);
  const overriding = offset === -1 ? undefined : request.configured[start + offset];
  return overriding === undefined
    ? undefined
    : { files: overriding.files, rules: Object.keys(overriding.rules) };
};

const readProjectionState = (request: {
  readonly cli: string;
  readonly folder: AbsolutePath;
  readonly config: string;
  readonly projection: string;
  readonly rules: readonly string[];
  readonly namespaces: ReadonlySet<string>;
}): Result<ProjectionState, RunnerFailure> => {
  const projected = printConfiguration({ ...request, config: request.projection });
  if (projected.outcome === "failed") return projected;
  const active = printConfiguration(request);
  if (active.outcome === "failed") return active;
  const ids = new Set(request.rules.flatMap((rule) => [rule, mapToShortRuleId(rule)]));
  const required = readEffectiveChecks({
    config: projected.value,
    ids,
    namespaces: request.namespaces,
  });
  const configured = readEffectiveChecks({
    config: active.value,
    ids,
    namespaces: request.namespaces,
  });
  if (JSON.stringify(configured.plugins) !== JSON.stringify(required.plugins))
    return { outcome: "ok", value: { state: "not-included", overriding: undefined } };
  const preservesOverrides =
    JSON.stringify(configured.overrides.slice(-required.overrides.length)) ===
    JSON.stringify(required.overrides);
  if (!preservesOverrides)
    return {
      outcome: "ok",
      value: {
        state: "not-included",
        overriding: findOverridingAfterProjection({
          configured: configured.overrides,
          required: required.overrides,
        }),
      },
    };
  return {
    outcome: "ok",
    value: { state: required.overrides.length > 1 ? "with-off-switches" : "included" },
  };
};

type ConfiguredSource = { readonly fileName: string; readonly source: string };

type ConfiguredRequest = {
  readonly cli: string;
  readonly folder: AbsolutePath;
  readonly config: string;
  readonly rules: readonly string[];
  readonly sources: readonly ConfiguredSource[];
  readonly disableConfiguration: string;
};

type MeasurementPlan =
  | { readonly kind: "adopted" }
  | { readonly kind: "raw"; readonly config: string };

type BatchRequest = ConfiguredRequest & { readonly measurement: MeasurementPlan };

type BatchObservation = {
  readonly linted: readonly string[];
  readonly sites: readonly OxlintSite[];
  readonly disables: readonly DisableDirective[];
};

const readBatchDisables = (
  request: BatchRequest,
): Result<readonly DisableDirective[], RunnerFailure> => {
  const { disableConfiguration } = request;
  const sources = new Map(
    request.sources
      .filter(({ source }) => findDisableMarker(source) !== null)
      .map(({ fileName, source }) => [fileName, Buffer.from(source)]),
  );
  const targets = [...sources.keys()];
  return targets.length === 0
    ? { outcome: "ok", value: [] }
    : disableInspection.read({
        ...request,
        config: disableConfiguration,
        targets,
        files: targets,
        sources,
      });
};

type BatchPrefixes = { readonly listing: readonly string[]; readonly lint: readonly string[] };

const SCOPE_ARGUMENTS = ["--disable-nested-config", "--no-error-on-unmatched-pattern"];

const listingPrefix = (request: {
  readonly config: string;
  readonly options: readonly string[];
}): readonly string[] => [
  "--config",
  request.config,
  ...SCOPE_ARGUMENTS,
  ...request.options,
  "--debug=files",
  "--",
];

const listFiles = (request: {
  readonly cli: string;
  readonly folder: AbsolutePath;
  readonly prefix: readonly string[];
  readonly files: readonly string[];
}): Result<readonly string[], RunnerFailure> => {
  const { files } = request;
  const listing = runOxlintCommand({ ...request, arguments: [...request.prefix, ...files] });
  if (listing.outcome === "failed") return listing;
  const listed = listing.value
    .split(/\r?\n/u)
    .filter(Boolean)
    .map((file) => file.replaceAll("\\", "/"));
  const requested = new Set(files);
  return listed.some((file) => !requested.has(file))
    ? createToolFailure({ detail: listing.value.trim() })
    : { outcome: "ok", value: listed };
};

const createBatchPrefixes = (
  request: Pick<BatchRequest, "config" | "measurement">,
): BatchPrefixes => {
  const { config, measurement } = request;
  return {
    listing: listingPrefix({ config, options: [] }),
    lint: [
      "--config",
      measurement.kind === "raw" ? measurement.config : config,
      ...SCOPE_ARGUMENTS,
      ...(measurement.kind === "raw" ? ["--no-ignore"] : []),
      "--format=json",
      "--threads=1",
      "--",
    ],
  };
};

const runBatch = (
  request: BatchRequest,
  prefixes: BatchPrefixes,
): Result<BatchObservation, RunnerFailure> => {
  const files = request.sources.map(({ fileName }) => fileName);
  const { measurement } = request;
  const inspected = readBatchDisables(request);
  if (inspected.outcome === "failed") return inspected;
  const disables = inspected.value;
  const listed = listFiles({ ...request, prefix: prefixes.listing, files });
  if (listed.outcome === "failed") return listed;
  const linted = listed.value;
  if (linted.length === 0) return { outcome: "ok", value: { linted, sites: [], disables } };
  const linting = runOxlintCommand({ ...request, arguments: [...prefixes.lint, ...linted] });
  if (linting.outcome === "failed") return linting;
  const read = readOxlintDiagnostics({
    purpose: measurement.kind === "raw" ? "raw-measurement" : "lint",
    text: linting.value,
  });
  if (read.outcome === "failed") return read;
  const output = read.value;
  if (output.number_of_files !== linted.length)
    return createToolFailure({
      detail: "Oxlint did not lint the files listed by its configuration",
    });
  if (measurement.kind === "raw" && output.number_of_rules !== request.rules.length)
    return createToolFailure({ detail: "Oxlint did not measure the selected Hone rules" });
  const codes = new Set(request.rules.map((rule) => rule.replace("/", "(") + ")"));
  const diagnostics = output.diagnostics.filter(
    ({ code }) => code === undefined || codes.has(code),
  );
  const sites = mapDiagnosticsToSites({ ...request, files, diagnostics });
  return sites.outcome === "failed"
    ? sites
    : { outcome: "ok", value: { linted, disables, sites: sites.value } };
};

const POSIX_ARGUMENT_BUDGET = 256 * 1024;

type BatchBudget = {
  readonly initialCost: number;
  readonly limit: number;
  readonly measureOperand: (fileName: string) => number;
};

const createBatchBudget = (request: {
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

const createOxlintBatches = <Source extends { readonly fileName: string }>(request: {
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

const NOTHING_OBSERVED: Result<BatchObservation, RunnerFailure> = {
  outcome: "ok",
  value: { linted: [], sites: [], disables: [] },
};

const runBatches = (request: BatchRequest): Result<BatchObservation, RunnerFailure> => {
  const prefixes = createBatchPrefixes(request);
  const budget = createBatchBudget({
    cli: request.cli,
    prefixes: [
      prefixes.listing,
      prefixes.lint,
      createOxlintProcessPrefix({
        config: request.disableConfiguration,
        options: OXLINT_DIRECTIVE_OPTIONS,
      }),
    ],
  });
  const batches = createOxlintBatches({ sources: request.sources, budget });
  return batches.reduce<Result<BatchObservation, RunnerFailure>>(
    (previous, { offset, sources }) => {
      if (previous.outcome === "failed") return previous;
      const observedBatch = runBatch({ ...request, sources }, prefixes);
      if (observedBatch.outcome === "failed") return observedBatch;
      return {
        outcome: "ok",
        value: {
          linted: [...previous.value.linted, ...observedBatch.value.linted],
          sites: [
            ...previous.value.sites,
            ...observedBatch.value.sites.map((site) => ({ ...site, index: site.index + offset })),
          ],
          disables: [...previous.value.disables, ...observedBatch.value.disables],
        },
      };
    },
    NOTHING_OBSERVED,
  );
};

export const readOxlintIgnorePattern = (request: {
  readonly cli: string;
  readonly folder: AbsolutePath;
  readonly config: string;
  readonly files: readonly string[];
  readonly pattern: string;
}): Result<"omits-files" | "keeps-files", RunnerFailure> => {
  const ordinary = listingPrefix({ config: request.config, options: [] });
  const withPattern = listingPrefix({
    config: request.config,
    options: [`--ignore-pattern=${request.pattern}`],
  });
  const budget = createBatchBudget({ cli: request.cli, prefixes: [ordinary, withPattern] });
  const batches = createOxlintBatches({
    sources: request.files.map((fileName) => ({ fileName })),
    budget,
  });
  const keeps: Result<"omits-files" | "keeps-files", RunnerFailure> = {
    outcome: "ok",
    value: "keeps-files",
  };
  try {
    return batches.reduce<Result<"omits-files" | "keeps-files", RunnerFailure>>(
      (previous, { sources }) => {
        if (previous.outcome === "failed" || previous.value === "omits-files") return previous;
        const files = sources.map(({ fileName }) => fileName);
        const normal = listFiles({ ...request, prefix: ordinary, files });
        if (normal.outcome === "failed") return normal;
        const retained = listFiles({ ...request, prefix: withPattern, files });
        if (retained.outcome === "failed") return retained;
        const kept = new Set(retained.value);
        return normal.value.some((file) => !kept.has(file))
          ? { outcome: "ok", value: "omits-files" }
          : previous;
      },
      keeps,
    );
  } catch (thrown) {
    return createToolFailure({ detail: failureDetailOf({ thrown }) });
  }
};

export type ConfiguredOxlintResult =
  | Extract<ProjectionState, { readonly state: "not-included" }>
  | ({ readonly state: "included" } & BatchObservation);

export const runConfiguredOxlint = (
  request: Omit<ConfiguredRequest, "rules"> & {
    readonly repoRoot: AbsolutePath;
    readonly projection: string;
    readonly rules: readonly SelectedOxlintRule[];
  },
): Result<ConfiguredOxlintResult, RunnerFailure> => {
  try {
    const rules = [...new Set(request.rules.map(({ id }) => id))];
    const namespaces = new Set(
      request.rules.flatMap((rule) => (rule.kind === "plugin" ? [rule.namespace] : [])),
    );
    const batch = { ...request, rules };
    const projection = readProjectionState({ ...batch, namespaces });
    if (projection.outcome === "failed") return projection;
    if (projection.value.state === "not-included")
      return { outcome: "ok", value: projection.value };
    const observed =
      projection.value.state === "included"
        ? runBatches({ ...batch, measurement: { kind: "adopted" } })
        : runInTemporaryDirectory({
            outside: request.repoRoot,
            use: (folder): Result<BatchObservation, RunnerFailure> => {
              const measurementConfig = path.join({ segments: [folder, ".oxlintrc.json"] });
              const written = text.write({
                path: measurementConfig,
                text: JSON.stringify(createMeasurementConfiguration(request.rules)),
              });
              if (written.outcome === "failed")
                return createToolFailure({ detail: written.error.detail });
              return runBatches({
                ...batch,
                measurement: { kind: "raw", config: measurementConfig },
              });
            },
          });
    if (observed.outcome === "failed")
      return observed.error.kind === "temporary-directory-failed"
        ? createToolFailure({
            detail: mapTemporaryDirectoryFailureToText({ failure: observed.error.failure }),
          })
        : { outcome: "failed", error: observed.error };
    return { outcome: "ok", value: { state: "included", ...observed.value } };
  } catch (thrown) {
    return createToolFailure({ detail: failureDetailOf({ thrown }) });
  }
};
