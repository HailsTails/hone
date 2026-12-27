import type { Anchor } from "../../../../../domain/finding/anchor.ts";
import { LINE_BREAK } from "../../../../../domain/line-break.ts";
import type { Result } from "../../../../../domain/result.ts";
import { mapEditionToReach } from "../../../../../domain/rule-set/edition-reach.ts";
import type { WrittenEdition } from "../../../../../domain/rule-set/edition-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { PieceFailure } from "../../../../../domain/runner/piece-failure-types.ts";
import {
  DEPENDENCY_SECTIONS,
  dependencySourceOf,
  locatedPackageManifestOf,
  PACKAGE_MANIFEST,
  PNPM_WORKSPACE,
  readPnpmCatalogSpecifiers,
  WORKFLOW,
} from "../../runner/pieces/dependency-files.ts";
import type { WalkerFile, WalkerPiece } from "../../runner/pieces/walker-piece.ts";

type Floating = "floating" | "fixed";

const CATALOG_EDITION: WrittenEdition = "2";

type Version = { readonly anchor: Anchor; readonly snippet: string };
type Versions = Result<readonly Version[] | undefined, PieceFailure>;

const EXACT_VERSION =
  /^[=v]?(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[\da-z.-]+)?(?:\+[\da-z.-]+)?$/i;
const LOCAL_SPECIFIER = /^(?:file|link|workspace):/;
const GIT_COMMIT = /#[\da-f]{40}$/i;
const ACTION_COMMIT = /@[\da-f]{40}$/i;
const DOCKER_DIGEST = /@sha256:[\da-f]{64}$/i;
const WORKFLOW_VERSION =
  /^\s*(?:-\s+)?(uses|(?:node|python|go|ruby|java|dotnet|bun|pnpm)-version)\s*:\s*(\S.*?)\s*$/;

const mapSpecifierToFloating = (text: string): Floating => {
  const specifier = text.trim();
  if (LOCAL_SPECIFIER.test(specifier) || GIT_COMMIT.test(specifier)) return "fixed";
  const version = specifier.startsWith("npm:")
    ? specifier.slice(specifier.lastIndexOf("@") + 1)
    : specifier;
  return EXACT_VERSION.test(version) ? "fixed" : "floating";
};

const mapWorkflowLineToFloating = (line: string): Floating => {
  const match = WORKFLOW_VERSION.exec(line.replace(/\s+#.*$/, ""));
  const versionText = match?.[2]?.replace(/^(?:'|")|(?:'|")$/g, "");
  if (versionText === undefined || versionText.includes("${{")) return "fixed";
  const isFloating =
    match?.[1] === "uses"
      ? !versionText.startsWith("./") &&
        !ACTION_COMMIT.test(versionText) &&
        !DOCKER_DIGEST.test(versionText)
      : !EXACT_VERSION.test(versionText);
  return isFloating ? "floating" : "fixed";
};

const mapManifestToFloatingVersions = (file: WalkerFile): Versions => {
  const manifest = locatedPackageManifestOf(file);
  if (manifest.outcome === "failed") return manifest;
  const { value: packageManifest } = manifest;
  if (packageManifest === undefined) return { outcome: "ok", value: undefined };
  const sections =
    packageManifest.get("private")?.value === true ? DEPENDENCY_SECTIONS : ["devDependencies"];
  const floating = sections.flatMap((section) =>
    Array.from(packageManifest.get(section)?.fields.values() ?? []).filter(
      ({ value: version }) =>
        typeof version === "string" &&
        !version.trim().startsWith("catalog:") &&
        mapSpecifierToFloating(version) === "floating",
    ),
  );
  const packageManager = packageManifest.get("packageManager");
  if (
    typeof packageManager?.value === "string" &&
    mapSpecifierToFloating(
      packageManager.value.slice(packageManager.value.lastIndexOf("@") + 1),
    ) === "floating"
  ) {
    floating.push(packageManager);
  }
  return { outcome: "ok", value: floating };
};

const mapCatalogToFloatingVersions = (file: WalkerFile): Versions => {
  const catalog = readPnpmCatalogSpecifiers(file);
  return catalog.outcome === "failed"
    ? catalog
    : {
        outcome: "ok",
        value: catalog.value?.filter(
          ({ specifier }) => mapSpecifierToFloating(specifier) === "floating",
        ),
      };
};

const mapWorkflowToFloatingVersions = (file: WalkerFile): Versions => {
  const source = dependencySourceOf({ ...file, accepts: WORKFLOW });
  return source.outcome === "failed"
    ? source
    : {
        outcome: "ok",
        value: source.value
          ?.split(LINE_BREAK)
          .flatMap((line, index) =>
            mapWorkflowLineToFloating(line) === "floating"
              ? [{ anchor: { line: index + 1, column: 0 }, snippet: line.trim() }]
              : [],
          ),
      };
};

const readFloatingVersions = (file: WalkerFile): Versions => {
  if (PACKAGE_MANIFEST.test(file.file)) return mapManifestToFloatingVersions(file);
  if (PNPM_WORKSPACE.test(file.file)) return mapCatalogToFloatingVersions(file);
  return mapWorkflowToFloatingVersions(file);
};

const createJudgingBindings = (request: {
  readonly file: WalkerFile;
  readonly bindings: readonly CheckBinding[];
}): readonly CheckBinding[] =>
  PNPM_WORKSPACE.test(request.file.file)
    ? request.bindings.filter(
        ({ edition }) =>
          mapEditionToReach({ edition, introducedIn: CATALOG_EDITION }) === "reached",
      )
    : request.bindings;

export const check: WalkerPiece = {
  createPreparedCheck: ({ bindings }) => ({
    outcome: "ok",
    value: {
      createFileCheck: (file) => {
        const judging = createJudgingBindings({ file, bindings });
        if (judging.length === 0) return { outcome: "ok", value: { kind: "skipped" } };
        const versions = readFloatingVersions(file);
        if (versions.outcome === "failed") return versions;
        if (versions.value === undefined) return { outcome: "ok", value: { kind: "skipped" } };
        const hits = versions.value.flatMap(({ anchor, snippet }) =>
          judging.map(({ address }) => ({ check: address, anchor, snippet })),
        );
        return { outcome: "ok", value: { kind: "complete", hits } };
      },
      readHits: () => ({ outcome: "ok", value: [] }),
    },
  }),
};
