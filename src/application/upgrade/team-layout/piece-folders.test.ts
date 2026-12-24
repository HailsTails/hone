import { assert, describe, expect, it, vi } from "vitest";

import { createCatalogueName } from "../../../domain/language-layer/catalogue-name.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import { createEdition } from "../../../domain/rule-set/create-edition.ts";
import type { Edition } from "../../../domain/rule-set/edition-types.ts";
import type {
  ImportsRewrittenOf,
  VersionOnePiece,
} from "../../ports/upgrade/version-one-team-layout.ts";
import { pieceFolderFilesOf } from "./piece-folders.ts";

const SCRATCH_PATHS = ["acme/mechanisms/audit/ACME-2", "scratch.ts", "helpers/pattern.ts"] as const;

const createScratch = (request: {
  readonly edition: Edition;
  readonly clause: ClauseAddress;
  readonly folder: RepoPath;
  readonly scratchModule: RepoPath;
  readonly patternFile: RepoPath;
}) => ({
  clause: request.clause,
  piece: {
    mechanism: "walker",
    settings: { module: "scratch.ts" },
    checkSettings: {},
    editions: { declared: [request.edition], default: request.edition, latest: request.edition },
    folder: request.folder,
    module: request.scratchModule,
    files: [
      { file: request.scratchModule, text: 'import "./helpers/pattern.ts";\n' },
      { file: request.patternFile, text: "export const pattern = 1;\n" },
    ],
  } satisfies VersionOnePiece,
});

const createDrafts = (request: {
  readonly edition: Edition;
  readonly clause: ClauseAddress;
  readonly folder: RepoPath;
  readonly scratchModule: RepoPath;
  readonly patternFile: RepoPath;
  readonly draftsModule: RepoPath;
}) => {
  const scratch = createScratch(request);
  return {
    clause: request.clause,
    piece: {
      ...scratch.piece,
      settings: { module: "drafts.ts" },
      module: request.draftsModule,
      files: [
        ...scratch.piece.files,
        { file: request.draftsModule, text: 'import "./helpers/pattern.ts";\n' },
      ],
    } satisfies VersionOnePiece,
  };
};

describe("pieceFolderFilesOf", () => {
  it("moves a folder only one clause uses into that clause's check, each file through the import rewriter", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const scratchClause = createClauseAddress("acme/ACME-2#scratch-files");
    assert(scratchClause.outcome === "ok");
    const folder = createRepoPath("acme/mechanisms/audit/ACME-2");
    assert(folder.outcome === "ok");
    const scratchModule = createRepoPath("scratch.ts");
    assert(scratchModule.outcome === "ok");
    const patternFile = createRepoPath("helpers/pattern.ts");
    assert(patternFile.outcome === "ok");
    const scratch = createScratch({
      edition: firstEdition.value,
      clause: scratchClause.value,
      folder: folder.value,
      scratchModule: scratchModule.value,
      patternFile: patternFile.value,
    });
    const scratchFile = createCatalogueName("scratch-file");
    assert(scratchFile.outcome === "ok");
    const scratchFiles = createCatalogueName("scratch-files");
    assert(scratchFiles.outcome === "ok");
    const importsRewrittenOf = vi
      .fn<ImportsRewrittenOf>()
      .mockReturnValue({ outcome: "ok", value: "rewritten\n" });

    const files = pieceFolderFilesOf({
      rootSegments: ["acme"],
      members: [{ ...scratch, check: { symptom: scratchFile.value, check: scratchFiles.value } }],
      importsRewrittenOf,
    });

    expect(files).toEqual({
      outcome: "ok",
      value: [
        { file: "acme/engines/walker/scratch-file/scratch-files/scratch.ts", text: "rewritten\n" },
        {
          file: "acme/engines/walker/scratch-file/scratch-files/helpers/pattern.ts",
          text: "rewritten\n",
        },
      ],
    });
    expect(importsRewrittenOf).toHaveBeenNthCalledWith(1, {
      text: 'import "./helpers/pattern.ts";\n',
      file: "acme/mechanisms/audit/ACME-2/scratch.ts",
      movedTo: "acme/engines/walker/scratch-file/scratch-files/scratch.ts",
      folder: "acme/mechanisms/audit/ACME-2",
      moved: new Map([
        [
          "acme/mechanisms/audit/ACME-2/scratch.ts",
          "acme/engines/walker/scratch-file/scratch-files/scratch.ts",
        ],
        [
          "acme/mechanisms/audit/ACME-2/helpers/pattern.ts",
          "acme/engines/walker/scratch-file/scratch-files/helpers/pattern.ts",
        ],
      ]),
    });
  });

  it("moves each clause's module to its own check and the shared files once to the clause first by name, with the moved files' imports rewritten", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const scratchClause = createClauseAddress("acme/ACME-2#scratch-files");
    assert(scratchClause.outcome === "ok");
    const draftClause = createClauseAddress("acme/ACME-2#draft-files");
    assert(draftClause.outcome === "ok");
    const folder = createRepoPath("acme/mechanisms/audit/ACME-2");
    assert(folder.outcome === "ok");
    const scratchModule = createRepoPath("scratch.ts");
    assert(scratchModule.outcome === "ok");
    const patternFile = createRepoPath("helpers/pattern.ts");
    assert(patternFile.outcome === "ok");
    const draftsModule = createRepoPath("drafts.ts");
    assert(draftsModule.outcome === "ok");
    const scratch = createScratch({
      edition: firstEdition.value,
      clause: scratchClause.value,
      folder: folder.value,
      scratchModule: scratchModule.value,
      patternFile: patternFile.value,
    });
    const drafts = createDrafts({
      edition: firstEdition.value,
      clause: draftClause.value,
      folder: folder.value,
      scratchModule: scratchModule.value,
      patternFile: patternFile.value,
      draftsModule: draftsModule.value,
    });
    const scratchFile = createCatalogueName("scratch-file");
    assert(scratchFile.outcome === "ok");
    const scratchFiles = createCatalogueName("scratch-files");
    assert(scratchFiles.outcome === "ok");
    const draftFiles = createCatalogueName("draft-files");
    assert(draftFiles.outcome === "ok");

    const files = pieceFolderFilesOf({
      rootSegments: ["acme"],
      members: [
        {
          ...scratch,
          check: { symptom: scratchFile.value, check: scratchFiles.value },
          piece: {
            ...drafts.piece,
            settings: scratch.piece.settings,
            module: scratch.piece.module,
          },
        },
        { ...drafts, check: { symptom: scratchFile.value, check: draftFiles.value } },
      ],
      importsRewrittenOf: vi
        .fn<ImportsRewrittenOf>()
        .mockReturnValue({ outcome: "ok", value: "rewritten\n" }),
    });

    expect(files).toEqual({
      outcome: "ok",
      value: [
        { file: "acme/engines/walker/scratch-file/scratch-files/scratch.ts", text: "rewritten\n" },
        {
          file: "acme/engines/walker/scratch-file/draft-files/helpers/pattern.ts",
          text: "rewritten\n",
        },
        { file: "acme/engines/walker/scratch-file/draft-files/drafts.ts", text: "rewritten\n" },
      ],
    });
  });

  it("refuses a folder whose one module serves several clauses, naming the module and the clauses", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const scratchClause = createClauseAddress("acme/ACME-2#scratch-files");
    assert(scratchClause.outcome === "ok");
    const draftClause = createClauseAddress("acme/ACME-2#draft-files");
    assert(draftClause.outcome === "ok");
    const folder = createRepoPath("acme/mechanisms/audit/ACME-2");
    assert(folder.outcome === "ok");
    const scratchModule = createRepoPath("scratch.ts");
    assert(scratchModule.outcome === "ok");
    const patternFile = createRepoPath("helpers/pattern.ts");
    assert(patternFile.outcome === "ok");
    const draftsModule = createRepoPath("drafts.ts");
    assert(draftsModule.outcome === "ok");
    const scratch = createScratch({
      edition: firstEdition.value,
      clause: scratchClause.value,
      folder: folder.value,
      scratchModule: scratchModule.value,
      patternFile: patternFile.value,
    });
    const drafts = createDrafts({
      edition: firstEdition.value,
      clause: draftClause.value,
      folder: folder.value,
      scratchModule: scratchModule.value,
      patternFile: patternFile.value,
      draftsModule: draftsModule.value,
    });
    const scratchFile = createCatalogueName("scratch-file");
    assert(scratchFile.outcome === "ok");
    const scratchFiles = createCatalogueName("scratch-files");
    assert(scratchFiles.outcome === "ok");
    const draftFiles = createCatalogueName("draft-files");
    assert(draftFiles.outcome === "ok");
    const importsRewrittenOf = vi.fn<ImportsRewrittenOf>();

    const files = pieceFolderFilesOf({
      rootSegments: ["acme"],
      members: [
        { ...scratch, check: { symptom: scratchFile.value, check: scratchFiles.value } },
        {
          ...drafts,
          check: { symptom: scratchFile.value, check: draftFiles.value },
          piece: scratch.piece,
        },
      ],
      importsRewrittenOf,
    });

    expect(files).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-folder-unsplittable",
        folder: "acme/mechanisms/audit/ACME-2",
        split: {
          fault: "module-shared",
          module: "scratch.ts",
          clauses: [drafts.clause, scratch.clause],
        },
      },
    });
    expect(importsRewrittenOf).not.toHaveBeenCalled();
  });

  it("refuses a moved file whose imports the rewriter cannot follow, naming the file and line", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const scratchClause = createClauseAddress("acme/ACME-2#scratch-files");
    assert(scratchClause.outcome === "ok");
    const folder = createRepoPath("acme/mechanisms/audit/ACME-2");
    assert(folder.outcome === "ok");
    const scratchModule = createRepoPath("scratch.ts");
    assert(scratchModule.outcome === "ok");
    const patternFile = createRepoPath("helpers/pattern.ts");
    assert(patternFile.outcome === "ok");
    const scratch = createScratch({
      edition: firstEdition.value,
      clause: scratchClause.value,
      folder: folder.value,
      scratchModule: scratchModule.value,
      patternFile: patternFile.value,
    });
    const scratchFile = createCatalogueName("scratch-file");
    assert(scratchFile.outcome === "ok");
    const scratchFiles = createCatalogueName("scratch-files");
    assert(scratchFiles.outcome === "ok");

    const files = pieceFolderFilesOf({
      rootSegments: ["acme"],
      members: [{ ...scratch, check: { symptom: scratchFile.value, check: scratchFiles.value } }],
      importsRewrittenOf: vi.fn<ImportsRewrittenOf>().mockReturnValue({
        outcome: "failed",
        error: { reason: "specifier-not-literal", line: 3 },
      }),
    });

    expect(files).toEqual({
      outcome: "failed",
      error: {
        kind: "piece-folder-unsplittable",
        folder: "acme/mechanisms/audit/ACME-2",
        split: {
          fault: "specifier-not-literal",
          file: "acme/mechanisms/audit/ACME-2/scratch.ts",
          line: 3,
        },
      },
    });
  });

  it("refuses a piece folder whose imports cannot be read, naming the folder and the failure", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const scratchClause = createClauseAddress("acme/ACME-2#scratch-files");
    assert(scratchClause.outcome === "ok");
    const folder = createRepoPath("acme/mechanisms/audit/ACME-2");
    assert(folder.outcome === "ok");
    const scratchModule = createRepoPath("scratch.ts");
    assert(scratchModule.outcome === "ok");
    const patternFile = createRepoPath("helpers/pattern.ts");
    assert(patternFile.outcome === "ok");
    const scratch = createScratch({
      edition: firstEdition.value,
      clause: scratchClause.value,
      folder: folder.value,
      scratchModule: scratchModule.value,
      patternFile: patternFile.value,
    });
    const scratchFile = createCatalogueName("scratch-file");
    assert(scratchFile.outcome === "ok");
    const scratchFiles = createCatalogueName("scratch-files");
    assert(scratchFiles.outcome === "ok");

    const files = pieceFolderFilesOf({
      rootSegments: ["acme"],
      members: [{ ...scratch, check: { symptom: scratchFile.value, check: scratchFiles.value } }],
      importsRewrittenOf: vi.fn<ImportsRewrittenOf>().mockReturnValue({
        outcome: "failed",
        error: {
          reason: "sites-unread",
          failure: { kind: "runner-invalid", mechanism: "walker", detail: "no readSites" },
        },
      }),
    });

    expect(files).toStrictEqual({
      outcome: "failed",
      error: {
        kind: "imports-unread",
        folder: "acme/mechanisms/audit/ACME-2",
        failure: { kind: "runner-invalid", mechanism: "walker", detail: "no readSites" },
      },
    });
  });
});
