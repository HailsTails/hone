import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import { mapTextToCheckNames } from "../../../src/domain/language-layer/check-address-text.ts";
import { createAbsoluteRoot } from "../../../src/domain/repository/absolute-path.ts";
import { createMemberClauseIndex } from "../../../src/domain/rule-set/upgrade/clause-address.ts";
import { createClauseAddress } from "../../../src/domain/rule-set/upgrade/create-clause-address.ts";
import { createPathPort } from "../../../src/infrastructure/node/path-port.ts";
import type {
  NamedClause,
  VersionOneNames,
} from "../../../src/infrastructure/upgrade/version-one-names/version-one-names.ts";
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

  it("reads the engine bindings and the version 1 names' pieces under the root it is given", () => {
    const packageRoot = createAbsoluteRoot("/p");
    assert(packageRoot.outcome === "ok");
    const testBody = createClauseAddress("CD-27#test-body-logic");
    assert(testBody.outcome === "ok");
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>(),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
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
    const ports = createPublishedPackagePorts({
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        fileText,
        scratch,
        bundler: { bundle: vi.fn<BundlerPort["bundle"]>() },
        declarations: { emit: vi.fn<DeclarationPort["emit"]>() },
      },
    });
    const sources = ports.createCatalogueSources({ root: packageRoot.value });
    const randomCall = { name: "random-call", symptom: { name: "ambient-randomness" } };
    const testBodyClause: NamedClause = {
      clause: testBody.value,
      kind: "mechanical",
      anchor: { kind: "file" },
      checks: [{ name: "test-body", symptom: { name: "branch-in-a-test" } }],
    };
    const names: VersionOneNames = {
      clauses: [],
      claimsPieceForms: [testBody.value],
      namedClauses: createMemberClauseIndex({ members: [testBodyClause] }),
      clauseOfCheck: new Map(),
      formatsOfToday: {},
    };

    sources.engineBindings.read({ checks: [randomCall] });
    sources.versionOneSights.read({ names });
    const asked = vi.mocked(fileText.exists).mock.calls;

    expect(asked).toEqual([
      [{ path: "/p/src/infrastructure/engines/walker/ambient-randomness/random-call/piece.json" }],
      [{ path: "/p/src/infrastructure/engines/eslint/ambient-randomness/random-call/piece.json" }],
      [{ path: "/p/src/infrastructure/engines/oxlint/ambient-randomness/random-call/piece.json" }],
      [{ path: "/p/src/infrastructure/engines/review/ambient-randomness/random-call/piece.json" }],
      [{ path: "/p/src/infrastructure/engines/walker/branch-in-a-test/test-body/piece.json" }],
    ]);
    expect(fileText.read).not.toHaveBeenCalled();
  });

  it("reads a check's own walker piece under the root it is given", () => {
    const packageRoot = createAbsoluteRoot("/package");
    assert(packageRoot.outcome === "ok");
    const assertionCheck = mapTextToCheckNames({ text: "call-inside-an-assertion#test-body" });
    assert(assertionCheck !== undefined);
    const fileText: FileTextPort = {
      read: vi.fn<FileTextPort["read"]>(),
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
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
    const ports = createPublishedPackagePorts({
      ports: {
        path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
        fileText,
        scratch,
        bundler: { bundle: vi.fn<BundlerPort["bundle"]>() },
        declarations: { emit: vi.fn<DeclarationPort["emit"]>() },
      },
    });
    const sources = ports.createCatalogueSources({ root: packageRoot.value });

    const forms = sources.versionOneSights.readCheckForms(assertionCheck);

    expect(forms).toEqual({ outcome: "ok", value: [] });
    expect(fileText.exists).toHaveBeenCalledExactlyOnceWith({
      path: "/package/src/infrastructure/engines/walker/call-inside-an-assertion/test-body/piece.json",
    });
  });
});
