import { describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import { createPathPort } from "../../../src/infrastructure/node/path-port.ts";
import type { ScratchFilesPort } from "../../install-proof/install-proof-ports.ts";
import type { DeclarationPort } from "../type-declarations/package-declarations.ts";
import type { BundlerPort } from "./esbuild-bundler-port.ts";
import { createPublishedPackagePorts } from "./package-build.ts";

describe("createPublishedPackagePorts", () => {
  it("binds each read, stage and output port the build uses onto the file-text and scratch ports, and hands on the path, bundler and declaration ports", () => {
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>(),
      exists: vi.fn<FileTextPort["exists"]>(),
      write: vi.fn<FileTextPort["write"]>(),
    };
    const scratch: ScratchFilesPort = {
      createTemporaryDirectory: vi.fn<ScratchFilesPort["createTemporaryDirectory"]>(),
      removeTree: vi.fn<ScratchFilesPort["removeTree"]>(),
      makeDirectory: vi.fn<ScratchFilesPort["makeDirectory"]>(),
      copyTree: vi.fn<ScratchFilesPort["copyTree"]>(),
      listTree: vi.fn<ScratchFilesPort["listTree"]>(),
      digestOf: vi.fn<ScratchFilesPort["digestOf"]>(),
      realPathOf: vi.fn<ScratchFilesPort["realPathOf"]>(),
    };
    const path = createPathPort({ flavour: "posix", workingDirectory: () => "/" });
    const bundler: BundlerPort = { bundle: vi.fn<BundlerPort["bundle"]>() };
    const declarations: DeclarationPort = { emit: vi.fn<DeclarationPort["emit"]>() };

    const ports = createPublishedPackagePorts({
      ports: { path, fileText, scratch, bundler, declarations },
    });

    expect(ports).toEqual({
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
      createCatalogueSources: expect.any(Function),
    });
  });
});
