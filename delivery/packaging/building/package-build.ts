import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../src/application/ports/host/path-port.ts";
import type { Result } from "../../../src/domain/result.ts";
import {
  readCheckForms,
  readPieceSights,
} from "../../../src/infrastructure/content-files/rule-sets/installed-pieces.ts";
import { createEngineBindingsRepository } from "../../../src/infrastructure/engines/piece-engines.ts";
import type { ScratchFilesPort } from "../../install-proof/install-proof-ports.ts";
import type { DeclarationPort } from "../type-declarations/package-declarations.ts";
import type { BuildFailure } from "./build-failure.ts";
import type { BundlerPort } from "./esbuild-bundler-port.ts";
import type { BuiltPackage } from "./package-output.ts";
import { type PublishedPackagePorts, writePublishedPackage } from "./published-package.ts";

export type { BuiltPackage } from "./package-output.ts";

export type PackageBuildPorts = {
  readonly path: PathPort;
  readonly fileText: FileTextPort;
  readonly scratch: ScratchFilesPort;
  readonly bundler: BundlerPort;
  readonly declarations: DeclarationPort;
};

export const createPublishedPackagePorts = (request: {
  readonly ports: PackageBuildPorts;
}): PublishedPackagePorts => {
  const { path, fileText, scratch, bundler, declarations } = request.ports;
  return {
    path,
    listSourceFolder: scratch.listTree,
    findRootFile: fileText.exists,
    readPiece: fileText.read,
    readManifest: fileText.read,
    readLock: fileText.read,
    readStagedSource: fileText.read,
    readShippedFile: fileText.read,
    createStage: scratch.createTemporaryDirectory,
    stageTree: scratch.copyTree,
    writeStagedSource: fileText.write,
    removeStage: scratch.removeTree,
    clearOutput: scratch.removeTree,
    makeOutputFolder: scratch.makeDirectory,
    writeOutput: fileText.write,
    bundler,
    declarations,
    createCatalogueSources: ({ root }) => ({
      engineBindings: createEngineBindingsRepository({
        fileText,
        path,
        ruleSetRoot: root,
        installRoot: root,
      }),
      clauses: {
        read: ({ names }) => readPieceSights({ fileText, path, installRoot: root, names }),
        readCheckForms: (check) => readCheckForms({ fileText, path, installRoot: root, check }),
      },
    }),
  };
};

export const buildPackage = (request: {
  readonly ports: PackageBuildPorts;
  readonly packageRoot: string;
  readonly outputRoot: string;
}): Promise<Result<BuiltPackage, BuildFailure>> =>
  writePublishedPackage({
    ports: createPublishedPackagePorts({ ports: request.ports }),
    packageRoot: request.packageRoot,
    outputRoot: request.outputRoot,
  });
