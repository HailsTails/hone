import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../src/application/ports/host/path-port.ts";
import type { ScratchFilesPort } from "../../install-proof/install-proof-ports.ts";
import { bundleInStage } from "../building/bundle-in-stage.ts";
import type { BundlerPort } from "../building/esbuild-bundler-port.ts";
import { buildPackage, type PackageDoers } from "../building/package-build.ts";
import { readPackageSource } from "../building/read-package-source.ts";
import { renderCataloguePages } from "../building/render-catalogue-pages.ts";
import { writePackage } from "../building/write-package.ts";
import {
  type DeclarationPort,
  declarationFilesOf,
  type PublicTypeEntry,
} from "../type-declarations/package-declarations.ts";
import type { PackageBuilderPort } from "./package-builder-port.ts";

export type PackageBuildPorts = {
  readonly path: PathPort;
  readonly fileText: FileTextPort;
  readonly scratch: ScratchFilesPort;
  readonly bundler: BundlerPort;
  readonly declarations: DeclarationPort;
};

export const createPackageDoers = (request: {
  readonly ports: PackageBuildPorts;
}): PackageDoers => {
  const { ports } = request;
  return {
    source: { read: (source) => readPackageSource({ ports, ...source }) },
    bundler: { bundle: (staged) => bundleInStage({ ports, ...staged }) },
    pages: { render: (pages) => renderCataloguePages({ ports, ...pages }) },
    declarations: {
      emit: ({ packageRoot, entries, requiredPeers }) =>
        declarationFilesOf({
          port: ports.declarations,
          sourceRoot: packageRoot,
          entries,
          requiredPeers,
        }),
    },
    writer: { write: (written) => writePackage({ ports, ...written }) },
  };
};

export const createPackageBuilder = (request: {
  readonly ports: PackageBuildPorts;
  readonly publicEntries: readonly PublicTypeEntry[];
}): PackageBuilderPort => ({
  run: ({ packageRoot, outputRoot }) =>
    buildPackage({
      doers: createPackageDoers({ ports: request.ports }),
      publicEntries: request.publicEntries,
      packageRoot,
      outputRoot,
    }),
});
