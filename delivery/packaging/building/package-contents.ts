import type { Result } from "../../../src/domain/result.ts";
import { packageFileStemOf, TOOL_IDENTITY } from "../../../src/domain/rule-set/tool-identity.ts";
import { publishManifestOf } from "../published-manifest/published-manifest.ts";
import { type PublicTypeEntry, typedExportOf } from "../type-declarations/package-declarations.ts";
import type { Bundle } from "./esbuild-bundler-port.ts";
import { createPackageFailure, mapProblemsToResult } from "./package-failure.ts";
import type { PackageFile } from "./package-file.ts";
import { deadLinksOf, versionMentionsOf } from "./package-guards.ts";
import { documentAuthorOf, type PackagePlan, SHIPPED_NODE_RANGE } from "./package-plan.ts";
import { MANIFEST_PATH } from "./read-package-source.ts";

type Contents = Result<readonly PackageFile[], string>;

const PACKAGE_FILE_STEM = packageFileStemOf({ packageName: TOOL_IDENTITY.packageName });

const listTopLevelNames = (request: {
  readonly files: readonly PackageFile[];
}): readonly string[] => [...new Set(request.files.map((file) => file.path.split("/")[0]))].sort();

const addPublishedManifest = (request: {
  readonly plan: PackagePlan;
  readonly developmentManifest: string;
  readonly typedEntries: readonly PublicTypeEntry[];
  readonly files: readonly PackageFile[];
}): Contents => {
  const manifest = publishManifestOf({
    developmentManifest: request.developmentManifest,
    identity: TOOL_IDENTITY,
    command: request.plan.command,
    files: listTopLevelNames({ files: request.files }),
    exported: request.plan.exported,
    typed: request.typedEntries.map((entry) => typedExportOf({ entry })),
    nodeRange: SHIPPED_NODE_RANGE,
  });
  return manifest.outcome === "failed"
    ? createPackageFailure({ label: "publish manifest", detail: manifest.error.detail })
    : { outcome: "ok", value: [{ path: MANIFEST_PATH, text: manifest.value }, ...request.files] };
};

const checkShippedPages = (request: {
  readonly files: readonly PackageFile[];
  readonly version: string;
}): Contents => {
  const linked = mapProblemsToResult({
    label: "a shipped page links to a file the package does not ship",
    problems: deadLinksOf({ files: request.files }),
  });
  if (linked.outcome === "failed") {
    return linked;
  }
  const versioned = mapProblemsToResult({
    label: "a shipped page names a Hone version, which goes stale on the next release",
    problems: versionMentionsOf({
      files: request.files.filter((file) => documentAuthorOf(file) === "maintainer"),
      tarballStem: PACKAGE_FILE_STEM,
      version: request.version,
    }),
  });
  return versioned.outcome === "failed" ? versioned : { outcome: "ok", value: request.files };
};

export const createPackageContents = (request: {
  readonly plan: PackagePlan;
  readonly bundle: Bundle;
  readonly copied: readonly PackageFile[];
  readonly pages: readonly PackageFile[];
  readonly declarations: readonly PackageFile[];
  readonly developmentManifest: string;
  readonly version: string;
  readonly typedEntries: readonly PublicTypeEntry[];
}): Contents => {
  const manifested = addPublishedManifest({
    ...request,
    files: [
      ...request.bundle.outputs.map(({ path, text }) => ({ path, text })),
      ...request.copied,
      ...request.pages,
      ...request.plan.pieces,
      ...request.declarations,
    ],
  });
  return manifested.outcome === "failed"
    ? manifested
    : checkShippedPages({ files: manifested.value, version: request.version });
};
