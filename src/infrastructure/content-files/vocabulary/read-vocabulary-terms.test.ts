import { assert, describe, expect, it, vi } from "vitest";

import type { DirectoryPort } from "../../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createPathPort } from "../../node/path-port.ts";
import { readVocabularyTerms } from "./read-vocabulary-terms.ts";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/team" });

describe("readVocabularyTerms", () => {
  it("reads each term under the rule set's vocabulary folder, named by its file", () => {
    const ruleSetRoot = createAbsoluteRoot("/team");
    assert(ruleSetRoot.outcome === "ok");
    const exists = vi.fn<FileTextPort["exists"]>().mockReturnValue("present");
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: "# Over\n" })
      .mockReturnValueOnce({
        outcome: "ok",
        value: '{ "kind": "name-ending", "word": "Over", "notEndingIn": ["CarriedOver"] }',
      })
      .mockReturnValueOnce({ outcome: "ok", value: "# Via\n" })
      .mockReturnValueOnce({ outcome: "ok", value: '{ "kind": "plain-word", "word": "Via" }' });
    const list = vi.fn<DirectoryPort["list"]>().mockReturnValueOnce({
      outcome: "ok",
      value: [
        { name: "via.md", kind: "file" },
        { name: "over.json", kind: "file" },
        { name: "over.md", kind: "file" },
        { name: "via.json", kind: "file" },
      ],
    });

    const terms = readVocabularyTerms({
      fileText: { exists, read, write: vi.fn<FileTextPort["write"]>() },
      directory: { list, create: vi.fn<DirectoryPort["create"]>() },
      path: PATH,
      ruleSetRoot: ruleSetRoot.value,
    });

    expect({ terms, looked: exists.mock.calls, listed: list.mock.calls }).toEqual({
      terms: {
        outcome: "ok",
        value: [
          { name: "over", kind: "name-ending", word: "Over", notEndingIn: ["CarriedOver"] },
          { name: "via", kind: "plain-word", word: "Via" },
        ],
      },
      looked: [[{ path: "/team/rules/typescript/vocabulary" }]],
      listed: [[{ path: "/team/rules/typescript/vocabulary" }]],
    });
  });

  it("holds no term for a rule set with no vocabulary folder, listing nothing", () => {
    const ruleSetRoot = createAbsoluteRoot("/team");
    assert(ruleSetRoot.outcome === "ok");
    const list = vi.fn<DirectoryPort["list"]>();

    const terms = readVocabularyTerms({
      fileText: {
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
        read: vi.fn<FileTextPort["read"]>(),
        write: vi.fn<FileTextPort["write"]>(),
      },
      directory: { list, create: vi.fn<DirectoryPort["create"]>() },
      path: PATH,
      ruleSetRoot: ruleSetRoot.value,
    });

    expect({ terms, listed: list.mock.calls }).toEqual({
      terms: { outcome: "ok", value: [] },
      listed: [],
    });
  });

  it("fails naming a term whose facts do not fit a term", () => {
    const ruleSetRoot = createAbsoluteRoot("/team");
    assert(ruleSetRoot.outcome === "ok");
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: "# Of\n" })
      .mockReturnValueOnce({ outcome: "ok", value: '{ "kind": "name-ending", "word": "of" }' });

    const terms = readVocabularyTerms({
      fileText: {
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
        read,
        write: vi.fn<FileTextPort["write"]>(),
      },
      directory: {
        list: vi.fn<DirectoryPort["list"]>().mockReturnValueOnce({
          outcome: "ok",
          value: [
            { name: "of.md", kind: "file" },
            { name: "of.json", kind: "file" },
          ],
        }),
        create: vi.fn<DirectoryPort["create"]>(),
      },
      path: PATH,
      ruleSetRoot: ruleSetRoot.value,
    });

    expect(terms).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/team/rules/typescript/vocabulary/of.json",
        detail: "✖ Invalid string: must match pattern /^[A-Z][a-z]+$/\n  → at word",
      },
    });
  });

  it("fails naming the joined folder when the path port joins the rule set's root into a relative path", () => {
    const ruleSetRoot = createAbsoluteRoot("/team");
    assert(ruleSetRoot.outcome === "ok");
    const exists = vi.fn<FileTextPort["exists"]>();
    const join = vi.fn<PathPort["join"]>().mockReturnValue("team/rules");

    const terms = readVocabularyTerms({
      fileText: {
        exists,
        read: vi.fn<FileTextPort["read"]>(),
        write: vi.fn<FileTextPort["write"]>(),
      },
      directory: { list: vi.fn<DirectoryPort["list"]>(), create: vi.fn<DirectoryPort["create"]>() },
      path: { join },
      ruleSetRoot: ruleSetRoot.value,
    });

    expect({ terms, joined: join.mock.calls, looked: exists.mock.calls }).toEqual({
      terms: {
        outcome: "failed",
        error: { kind: "file-unreadable", path: "team/rules", detail: "is not an absolute path" },
      },
      joined: [[{ segments: ["/team", "rules"] }]],
      looked: [],
    });
  });
});
