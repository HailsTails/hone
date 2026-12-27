import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../../../application/ports/host/path-port.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import type { EslintConfigLookup } from "../../../../../domain/settings/eslint-config-lookup.ts";
import { mapTextToJson } from "../../../../content-files/parsed-json.ts";
import { eslintVersionFileSchema } from "../native-exceptions/eslint-file-schemas.ts";
import {
  createPackageScriptsReader,
  eslintInvocationsInScript,
  type PackageScripts,
  trackedPackagePaths,
} from "../native-exceptions/package-script-scanner.ts";

export type ConfigLookup =
  | { readonly kind: "nearest-to-file" }
  | { readonly kind: "repository-root"; readonly configFile: string };

type EslintMajor = number | "unknown";

const ROOT_LOOKUP_MAJOR = 9;

const ESLINT_PACKAGE_JSON = ["node_modules", "eslint", "package.json"];

const FLAG_OPTION = "--flag";

const FLAG_OPTION_JOINED = `${FLAG_OPTION}=`;

const NEAREST_LOOKUP_FLAGS: ReadonlySet<string> = new Set([
  "v10_config_lookup_from_file",
  "unstable_config_lookup_from_file",
]);

export const CONFIG_FILE_NAMES: readonly string[] = [
  "eslint.config.js",
  "eslint.config.mjs",
  "eslint.config.cjs",
  "eslint.config.ts",
  "eslint.config.mts",
  "eslint.config.cts",
];

const NEAREST: ConfigLookup = { kind: "nearest-to-file" };

type LookupRequest = {
  readonly fileText: Pick<FileTextPort, "exists" | "read">;
  readonly path: PathPort;
  readonly repoRoot: AbsolutePath;
  readonly trackedPaths: readonly RepoPath[];
};

const readInstalledEslintMajor = (
  request: Pick<LookupRequest, "fileText" | "path" | "repoRoot">,
): EslintMajor => {
  const text = request.fileText.read({
    path: request.path.join({ segments: [request.repoRoot, ...ESLINT_PACKAGE_JSON] }),
  });
  if (text.outcome === "failed") {
    return "unknown";
  }
  const json = mapTextToJson({ text: text.value });
  const parsed = json.outcome === "ok" ? eslintVersionFileSchema.safeParse(json.value) : undefined;
  const major = parsed?.success ? Number.parseInt(parsed.data.version, 10) : Number.NaN;
  return Number.isNaN(major) ? "unknown" : major;
};

const flagsNamedBy = (request: { readonly options: readonly string[] }): readonly string[] =>
  request.options.flatMap((option, index) => {
    if (option.startsWith(FLAG_OPTION_JOINED)) {
      return [option.slice(FLAG_OPTION_JOINED.length)];
    }
    const next = request.options[index + 1];
    return option === FLAG_OPTION && next !== undefined ? [next] : [];
  });

type ScriptsLookup = "selects-nearest" | "selects-root";

const mapScriptsToLookup = (request: { readonly scripts: PackageScripts }): ScriptsLookup =>
  Object.values(request.scripts)
    .flatMap((script) => eslintInvocationsInScript({ script }))
    .flatMap((invocation) => flagsNamedBy({ options: invocation.options }))
    .some((flag) => NEAREST_LOOKUP_FLAGS.has(flag))
    ? "selects-nearest"
    : "selects-root";

const readScriptsLookup = (request: LookupRequest): Result<ScriptsLookup, RunnerFailure> => {
  const readScripts = createPackageScriptsReader(request);
  return trackedPackagePaths(request.trackedPaths).reduce<Result<ScriptsLookup, RunnerFailure>>(
    (lookup, packagePath) => {
      if (lookup.outcome === "failed") {
        return lookup;
      }
      const scripts = readScripts({ packagePath });
      if (scripts.outcome === "failed") {
        return scripts;
      }
      return lookup.value === "selects-nearest"
        ? lookup
        : { outcome: "ok", value: mapScriptsToLookup({ scripts: scripts.value }) };
    },
    { outcome: "ok", value: "selects-root" },
  );
};

const rootConfigFile = (
  request: Pick<LookupRequest, "fileText" | "path" | "repoRoot">,
): string | undefined =>
  CONFIG_FILE_NAMES.map((name) => request.path.join({ segments: [request.repoRoot, name] })).find(
    (candidate) => request.fileText.exists({ path: candidate }) === "present",
  );

export type FolderConfiguration = "configured" | "unconfigured";

export const folderConfigurationOf = (
  request: Pick<LookupRequest, "fileText" | "path" | "repoRoot"> & { readonly folder: RepoPath },
): FolderConfiguration =>
  CONFIG_FILE_NAMES.some(
    (name) =>
      request.fileText.exists({
        path: request.path.join({ segments: [request.repoRoot, request.folder, name] }),
      }) === "present",
  )
    ? "configured"
    : "unconfigured";

const readDetectedLookup = (request: LookupRequest): Result<EslintConfigLookup, RunnerFailure> => {
  if (readInstalledEslintMajor(request) !== ROOT_LOOKUP_MAJOR) {
    return { outcome: "ok", value: "nearest-to-file" };
  }
  const scripts = readScriptsLookup(request);
  if (scripts.outcome === "failed") {
    return scripts;
  }
  return {
    outcome: "ok",
    value: scripts.value === "selects-nearest" ? "nearest-to-file" : "repository-root",
  };
};

export const readConfigLookup = (
  request: LookupRequest & { readonly declared: EslintConfigLookup | undefined },
): Result<EslintConfigLookup, RunnerFailure> =>
  request.declared === undefined
    ? readDetectedLookup(request)
    : { outcome: "ok", value: request.declared };

export const createConfigLookup = (
  request: LookupRequest & { readonly lookup: EslintConfigLookup; readonly settingsFile: string },
): Result<ConfigLookup, RunnerFailure> => {
  if (request.lookup === "nearest-to-file") {
    return { outcome: "ok", value: NEAREST };
  }
  const configFile = rootConfigFile(request);
  return configFile === undefined
    ? {
        outcome: "failed",
        error: {
          kind: "team-config-unloadable",
          detail: { kind: "root-config-missing", settingsFile: request.settingsFile },
        },
      }
    : { outcome: "ok", value: { kind: "repository-root", configFile } };
};
