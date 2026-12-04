import type { Result } from "../../../src/domain/result.ts";
import {
  dependencyRangesOf,
  packageVersionOf,
  peerKindsOf,
  peerNamesOf,
} from "../published-manifest/published-manifest.ts";
import type { PublicTypeEntry } from "../type-declarations/package-declarations.ts";
import type { BuiltPackage } from "./built-package.ts";
import type { CataloguePagesPort } from "./catalogue-pages-port.ts";
import type { DeclarationFilesPort } from "./declaration-files-port.ts";
import { createPackageContents } from "./package-contents.ts";
import { createPackageFailure } from "./package-failure.ts";
import type { PackageFile } from "./package-file.ts";
import { checkBundle, checkLockedRanges } from "./package-guards.ts";
import { externalPackagesOf } from "./package-plan.ts";
import type { PackageSourcePort } from "./package-source-port.ts";
import type { PackageWriterPort } from "./package-writer-port.ts";
import { MANIFEST_PATH } from "./read-package-source.ts";
import type { StagedBundlePort } from "./staged-bundle-port.ts";

export type PackageDoers = {
  readonly source: PackageSourcePort;
  readonly bundler: StagedBundlePort;
  readonly pages: CataloguePagesPort;
  readonly declarations: DeclarationFilesPort;
  readonly writer: PackageWriterPort;
};

type Built<Value> = Result<Value, string>;

type ManifestFacts = {
  readonly declared: readonly string[];
  readonly requiredPeers: readonly string[];
  readonly version: string;
};

const createManifestFacts = (request: {
  readonly developmentManifest: string;
  readonly lock: PackageFile;
}): Built<ManifestFacts> => {
  const peerNames = peerNamesOf({ developmentManifest: request.developmentManifest });
  if (peerNames.outcome === "failed") {
    return createPackageFailure({ label: MANIFEST_PATH, detail: peerNames.error.detail });
  }
  const peers = peerKindsOf({ developmentManifest: request.developmentManifest });
  if (peers.outcome === "failed") {
    return createPackageFailure({ label: MANIFEST_PATH, detail: peers.error.detail });
  }
  const ranges = dependencyRangesOf({ developmentManifest: request.developmentManifest });
  if (ranges.outcome === "failed") {
    return createPackageFailure({ label: MANIFEST_PATH, detail: ranges.error.detail });
  }
  const locked = checkLockedRanges({ lock: request.lock, ranges: ranges.value });
  if (locked.outcome === "failed") {
    return locked;
  }
  const version = packageVersionOf({ developmentManifest: request.developmentManifest });
  return version.outcome === "failed"
    ? createPackageFailure({ label: MANIFEST_PATH, detail: version.error.detail })
    : {
        outcome: "ok",
        value: {
          declared: [...peerNames.value, ...Object.keys(locked.value)],
          requiredPeers: Object.keys(peers.value).filter(
            (peer) => peers.value[peer] === "required",
          ),
          version: version.value,
        },
      };
};

const createPackageFiles = async (request: {
  readonly doers: PackageDoers;
  readonly publicEntries: readonly PublicTypeEntry[];
  readonly packageRoot: string;
}): Promise<Built<readonly PackageFile[]>> => {
  const source = request.doers.source.read({ packageRoot: request.packageRoot });
  if (source.outcome === "failed") {
    return source;
  }
  const { plan, developmentManifest, lock, copied } = source.value;
  const manifest = createManifestFacts({ developmentManifest, lock });
  if (manifest.outcome === "failed") {
    return manifest;
  }
  const bundled = await request.doers.bundler.bundle({
    packageRoot: request.packageRoot,
    entryPoints: plan.entryPoints,
    external: externalPackagesOf({ packages: manifest.value.declared }),
  });
  if (bundled.outcome === "failed") {
    return bundled;
  }
  const bundle = checkBundle({
    entryPoints: plan.entryPoints,
    declared: manifest.value.declared,
    bundle: bundled.value,
  });
  if (bundle.outcome === "failed") {
    return bundle;
  }
  const pages = request.doers.pages.render({ packageRoot: request.packageRoot, copied });
  if (pages.outcome === "failed") {
    return pages;
  }
  const declarations = await request.doers.declarations.emit({
    packageRoot: request.packageRoot,
    entries: request.publicEntries,
    requiredPeers: manifest.value.requiredPeers,
  });
  return declarations.outcome === "failed"
    ? declarations
    : createPackageContents({
        plan,
        bundle: bundle.value,
        copied,
        pages: pages.value,
        declarations: declarations.value,
        developmentManifest,
        version: manifest.value.version,
        typedEntries: request.publicEntries,
      });
};

export const buildPackage = async (request: {
  readonly doers: PackageDoers;
  readonly publicEntries: readonly PublicTypeEntry[];
  readonly packageRoot: string;
  readonly outputRoot: string;
}): Promise<Built<BuiltPackage>> => {
  const files = await createPackageFiles(request);
  return files.outcome === "failed"
    ? files
    : request.doers.writer.write({ outputRoot: request.outputRoot, files: files.value });
};
