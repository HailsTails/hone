import { assert, describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createClauseAddress } from "../../../domain/rule-set/upgrade/create-clause-address.ts";
import { createPathPort } from "../../node/path-port.ts";
import { readInstallChecks } from "./install-checks.ts";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/install" });

const INSTALL_ROOT = "/install";

const NAMES_PATH = "/install/src/infrastructure/upgrade/version-one-names/version-one-names.json";

const NAMES_TEXT = `{
  "version": 1,
  "clauses": [
    { "clause": "CD-14#class-syntax", "sight": { "kind": "one-symptom", "symptom": "authored-class-or-this" }, "checks": ["authored-class-or-this#static-members-only", "authored-class-or-this#class-keyword"], "anchor": { "kind": "keyword", "keyword": "class" } },
    { "clause": "CD-14#class-intent", "sight": { "kind": "outside-the-cases" }, "checks": [] },
    { "clause": "CD-15#loops", "sight": { "kind": "one-symptom", "symptom": "loop-keyword" }, "checks": ["loop-keyword#loop-statement"], "anchor": { "kind": "file" } }
  ],
  "recordKinds": {}
}`;

describe("readInstallChecks", () => {
  it("gives the checks the version 1 names map gives the clause, in address order", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
      read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({ outcome: "ok", value: NAMES_TEXT }),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const installChecks = readInstallChecks({
      fileText,
      path: PATH,
      installRoot: installRoot.value,
      clause: classSyntax.value,
    });

    expect(installChecks).toEqual({
      outcome: "ok",
      value: [
        { name: "class-keyword", symptom: { name: "authored-class-or-this" } },
        { name: "static-members-only", symptom: { name: "authored-class-or-this" } },
      ],
    });
    expect(fileText.read).toHaveBeenCalledExactlyOnceWith({ path: NAMES_PATH });
  });

  it("orders the checks by code unit, so a symptom's checks come before a longer symptom's", () => {
    const loops = createClauseAddress("CD-15#loops");
    assert(loops.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
      read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
        outcome: "ok",
        value:
          '{ "version": 1, "clauses": [{ "clause": "CD-15#loops", "sight": { "kind": "outside-the-cases" }, "checks": ["loop-keyword#loop-statement", "loop#loop-statement"], "anchor": { "kind": "file" } }], "recordKinds": {} }',
      }),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const installChecks = readInstallChecks({
      fileText,
      path: PATH,
      installRoot: installRoot.value,
      clause: loops.value,
    });

    expect(installChecks).toEqual({
      outcome: "ok",
      value: [
        { name: "loop-statement", symptom: { name: "loop" } },
        { name: "loop-statement", symptom: { name: "loop-keyword" } },
      ],
    });
  });

  it("gives no checks for a clause the map names with none", () => {
    const classIntent = createClauseAddress("CD-14#class-intent");
    assert(classIntent.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
      read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({ outcome: "ok", value: NAMES_TEXT }),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const installChecks = readInstallChecks({
      fileText,
      path: PATH,
      installRoot: installRoot.value,
      clause: classIntent.value,
    });

    expect(installChecks).toEqual({ outcome: "ok", value: [] });
  });

  it("fails as the map fails when it cannot be read", () => {
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
      read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
        outcome: "failed",
        error: { kind: "unreadable", path: NAMES_PATH, detail: "EACCES" },
      }),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const installChecks = readInstallChecks({
      fileText,
      path: PATH,
      installRoot: installRoot.value,
      clause: classSyntax.value,
    });

    expect(installChecks).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", path: NAMES_PATH, detail: "EACCES" },
    });
  });

  it("fails file-malformed at the names path when the names hold a team's clause", () => {
    const consoleCalls = createClauseAddress("acme/ACME-1#console-calls");
    assert(consoleCalls.outcome === "ok");
    const classSyntax = createClauseAddress("CD-14#class-syntax");
    assert(classSyntax.outcome === "ok");
    const installRoot = createAbsoluteRoot(INSTALL_ROOT);
    assert(installRoot.outcome === "ok");
    const fileText: FileTextPort = {
      exists: vi.fn<FileTextPort["exists"]>().mockReturnValueOnce("present"),
      read: vi.fn<FileTextPort["read"]>().mockReturnValueOnce({
        outcome: "ok",
        value:
          '{ "version": 1, "clauses": [{ "clause": "acme/ACME-1#console-calls", "sight": { "kind": "one-symptom", "symptom": "direct-console" }, "checks": ["direct-console#console-calls"], "anchor": { "kind": "file" } }], "recordKinds": {} }',
      }),
      write: vi.fn<FileTextPort["write"]>(),
    };

    const checks = readInstallChecks({
      fileText,
      path: PATH,
      installRoot: installRoot.value,
      clause: classSyntax.value,
    });

    expect(checks).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: NAMES_PATH,
        detail: {
          kind: "version-one-names",
          faults: [{ kind: "clause-of-another-rule-set", clause: consoleCalls.value }],
        },
      },
    });
  });
});
