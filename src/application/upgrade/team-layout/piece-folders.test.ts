import { assert, describe, expect, it, vi } from "vitest";

import { createCatalogueName } from "../../../domain/language-layer/catalogue-name.ts";
import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import { createEdition } from "../../../domain/rule-set/create-edition.ts";
import type { Edition } from "../../../domain/rule-set/edition-types.ts";
import { everyOk } from "../../../domain/settings/every-ok.ts";
import type {
  ImportsRewrittenOf,
  VersionOnePiece,
} from "../../ports/upgrade/version-one-team-layout.ts";
import { pieceFolderFilesOf } from "./piece-folders.ts";

const PIECE_ADDRESSES = ["acme/ACME-2#scratch-files", "acme/ACME-2#draft-files"] as const;

const createPiece = (edition: Edition): VersionOnePiece => ({
  mechanism: "walker",
  settings: { module: "scratch.ts" },
  checkSettings: {},
  editions: { declared: [edition], default: edition, latest: edition },
  folder: repoPathOf("acme/mechanisms/audit/ACME-2"),
  module: repoPathOf("scratch.ts"),
  files: [
    { file: repoPathOf("scratch.ts"), text: 'import "./helpers/pattern.ts";\n' },
    { file: repoPathOf("helpers/pattern.ts"), text: "export const pattern = 1;\n" },
  ],
});

const createScratch = (request: { readonly edition: Edition; readonly clause: ClauseAddress }) => ({
  clause: request.clause,
  piece: createPiece(request.edition),
});

const createDraftsPiece = (edition: Edition): VersionOnePiece => ({
  ...createPiece(edition),
  settings: { module: "drafts.ts" },
  module: repoPathOf("drafts.ts"),
  files: [
    ...createPiece(edition).files,
    { file: repoPathOf("drafts.ts"), text: 'import "./helpers/pattern.ts";\n' },
  ],
});

const createDrafts = (request: { readonly edition: Edition; readonly clause: ClauseAddress }) => ({
  clause: request.clause,
  piece: createDraftsPiece(request.edition),
});

describe("pieceFolderFilesOf", () => {
  it("moves a folder only one clause uses into that clause's check, each file through the import rewriter", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const scratchClause = createClauseAddress("acme/ACME-2#scratch-files");
    assert(scratchClause.outcome === "ok");
    const scratch = createScratch({ edition: firstEdition.value, clause: scratchClause.value });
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
    const addresses = everyOk({ entries: PIECE_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [scratchClause, draftClause] = addresses.value;
    const scratch = createScratch({ edition: firstEdition.value, clause: scratchClause });
    const draftsPiece = createDraftsPiece(firstEdition.value);
    const piece = createPiece(firstEdition.value);
    const drafts = createDrafts({ edition: firstEdition.value, clause: draftClause });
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
          piece: { ...draftsPiece, settings: piece.settings, module: piece.module },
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
    const addresses = everyOk({ entries: PIECE_ADDRESSES, resolve: createClauseAddress });
    assert(addresses.outcome === "ok");
    const [scratchClause, draftClause] = addresses.value;
    const scratch = createScratch({ edition: firstEdition.value, clause: scratchClause });
    const drafts = createDrafts({ edition: firstEdition.value, clause: draftClause });
    const piece = createPiece(firstEdition.value);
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
        { ...drafts, check: { symptom: scratchFile.value, check: draftFiles.value }, piece: piece },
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
    const scratch = createScratch({ edition: firstEdition.value, clause: scratchClause.value });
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
});
