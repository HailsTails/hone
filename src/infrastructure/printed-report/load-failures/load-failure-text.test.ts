import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import {
  mapLoadFailureToDetail,
  mapLoadFailureToText,
  mapLoadFailureToLines,
} from "./load-failure-text.ts";

const WALKER = "walker" as const;

describe("mapLoadFailureToText", () => {
  it("prints records-in-both-layouts with the file, then the folder", () => {
    const failureText = mapLoadFailureToText({
      failure: {
        kind: "records-in-both-layouts",
        path: "discipline-exceptions.json",
        folder: "discipline-exceptions",
      },
    });

    expect(failureText).toMatch(
      /^load failure: records-in-both-layouts discipline-exceptions\.json discipline-exceptions: [^\n]+\n$/u,
    );
  });

  it("prints records-unsplittable with the file and why", () => {
    const failureText = mapLoadFailureToText({
      failure: {
        kind: "records-unsplittable",
        path: "discipline-exceptions.json",
        fault: { kind: "keys-without-place", keys: ["notes"] },
      },
    });

    expect(failureText).toMatch(
      /^load failure: records-unsplittable discipline-exceptions\.json [^\n]*"notes"[^\n]*\n$/u,
    );
  });

  it("prints an untracked ESLint config root", () => {
    const root = createRepoPath("packages/Web");
    assert(root.outcome === "ok");
    const settingsFile = createRepoPath("hone.config.json");
    assert(settingsFile.outcome === "ok");

    const failureText = mapLoadFailureToText({
      failure: {
        kind: "config-root-untracked",
        root: root.value,
        settingsFile: settingsFile.value,
      },
    });

    expect(failureText).toMatch(/^load failure: config-root-untracked packages\/Web: [^\n]+\n$/u);
  });
  it("prints one line naming the kind and its detail", () => {
    const failureText = mapLoadFailureToText({
      failure: {
        kind: "git-failed",
        detail: {
          kind: "git-failed",
          command: "git ls-files",
          fault: { kind: "parser-text", parser: "git", text: "not a git repository" },
        },
      },
    });

    expect(failureText).toBe("load failure: git-failed git ls-files: not a git repository\n");
  });

  it("prints a malformed file's kind and path, then the fault its reader found", () => {
    const failureText = mapLoadFailureToText({
      failure: {
        kind: "file-malformed",
        path: "/repo/rules/version-one-names.json",
        detail: {
          kind: "version-one-names",
          faults: [{ kind: "check-named-twice", check: "loop-keyword#loops" }],
        },
      },
    });

    expect(failureText).toMatch(
      /^load failure: file-malformed \/repo\/rules\/version-one-names\.json ✖ loop-keyword#loops\b[^\n]*\n$/u,
    );
  });

  it("prints a file failure's path then its detail", () => {
    const failureText = mapLoadFailureToText({
      failure: { kind: "file-unreadable", path: "/repo/disciplines.json", detail: "EACCES" },
    });

    expect(failureText).toBe("load failure: file-unreadable /repo/disciplines.json EACCES\n");
  });

  it("prints an install without its symptom catalogue under the file-unreadable kind it has always printed", () => {
    const failureText = mapLoadFailureToText({
      failure: { kind: "symptom-catalogue-absent", path: "/install/rules" },
    });

    expect(failureText).toBe(
      "load failure: file-unreadable /install/rules the install holds no symptom catalogue\n",
    );
  });

  it("prints a duplicate-clause failure's bare then prefixed address", () => {
    const failureText = mapLoadFailureToText({
      failure: {
        kind: "duplicate-clause",
        address: "CD-14#class-syntax",
        prefixedAddress: "hone/CD-14#class-syntax",
      },
    });

    expect(failureText).toBe(
      "load failure: duplicate-clause CD-14#class-syntax hone/CD-14#class-syntax\n",
    );
  });

  it("prints a rule-set-name-collision failure's two names", () => {
    const failureText = mapLoadFailureToText({
      failure: { kind: "rule-set-name-collision", name: "acme", other: "acme-x" },
    });

    expect(failureText).toBe("load failure: rule-set-name-collision acme acme-x\n");
  });

  it("prints a mechanism-not-allowed failure's address then its mechanism", () => {
    const failureText = mapLoadFailureToText({
      failure: {
        kind: "mechanism-not-allowed",
        address: "CD-14#class-syntax",
        mechanism: WALKER,
      },
    });

    expect(failureText).toBe("load failure: mechanism-not-allowed CD-14#class-syntax walker\n");
  });

  it("prints judgement-clause-listed with its address", () => {
    const failureText = mapLoadFailureToText({
      failure: { kind: "judgement-clause-listed", address: "CD-14#library-construction" },
    });

    expect(failureText).toMatch(
      /^load failure: judgement-clause-listed CD-14#library-construction: [^\n]+\n$/u,
    );
  });

  it("prints runner-missing with its mechanism", () => {
    const failureText = mapLoadFailureToText({
      failure: { kind: "runner-missing", mechanism: WALKER },
    });

    expect(failureText).toBe("load failure: runner-missing walker\n");
  });

  it("prints a repository without its settings file in the settings' words", () => {
    const failureText = mapLoadFailureToText({
      failure: { kind: "config-absent", repo: "/work/shop" },
    });

    expect(failureText).toMatch(
      /^load failure: config-absent \/work\/shop holds no hone\.config\.json\b[^\n]*\n$/u,
    );
  });

  it("prints engine-missing under the runner-missing kind it has always printed", () => {
    const failureText = mapLoadFailureToText({
      failure: { kind: "engine-missing", engine: WALKER },
    });

    expect(failureText).toBe("load failure: runner-missing walker\n");
  });

  it("prints check-missing under the piece-missing kind it has always printed", () => {
    const failureText = mapLoadFailureToText({
      failure: { kind: "check-missing", address: "loop-keyword#loops", engine: WALKER },
    });

    expect(failureText).toBe("load failure: piece-missing loop-keyword#loops walker\n");
  });

  it("prints engine-invalid under the runner-invalid kind, with its engine, the module and why it cannot be loaded", () => {
    const failureText = mapLoadFailureToText({
      failure: {
        kind: "engine-invalid",
        engine: WALKER,
        fault: { kind: "module-unloadable", path: "/install/runner.ts", detail: "ENOENT" },
      },
    });

    expect(failureText).toMatch(
      /^load failure: runner-invalid walker [^\n]*\/install\/runner\.ts\b[^\n]*\bENOENT\n$/u,
    );
  });

  it("prints each failure of an engine-failed on its own runner-failed line", () => {
    const failureText = mapLoadFailureToText({
      failure: {
        kind: "engine-failed",
        engine: WALKER,
        failures: [
          { kind: "tool-failed", detail: { kind: "unconverted", text: "the parser crashed" } },
          { kind: "tool-failed", detail: { kind: "unconverted", text: "line one\nline two" } },
        ],
      },
    });

    expect(failureText).toBe(
      "load failure: runner-failed walker tool-failed the parser crashed\nload failure: runner-failed walker tool-failed line one\\nline two\n",
    );
  });

  it("prints the found version of an unsupported version as JSON", () => {
    const failureText = mapLoadFailureToText({
      failure: { kind: "unsupported-version", path: "/repo/disciplines.json", found: "1" },
    });

    expect(failureText).toBe('load failure: unsupported-version /repo/disciplines.json "1"\n');
  });

  it("prints runner-failed with its mechanism and the runner failure's kind and fields", () => {
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");

    const failureText = mapLoadFailureToText({
      failure: {
        kind: "runner-failed",
        mechanism: WALKER,
        failures: [{ kind: "file-unparseable", file: file.value, detail: "unexpected token" }],
      },
    });

    expect(failureText).toBe(
      "load failure: runner-failed walker file-unparseable src/a.ts unexpected token\n",
    );
  });

  it("prints each failure of a runner-failed on its own load failure line", () => {
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");

    const failureText = mapLoadFailureToText({
      failure: {
        kind: "runner-failed",
        mechanism: WALKER,
        failures: [
          { kind: "tool-failed", detail: { kind: "unconverted", text: "the parser crashed" } },
          { kind: "file-unparseable", file: file.value, detail: "unexpected token" },
        ],
      },
    });

    expect(failureText).toBe(
      "load failure: runner-failed walker tool-failed the parser crashed\nload failure: runner-failed walker file-unparseable src/a.ts unexpected token\n",
    );
  });

  it("escapes a line feed and a carriage return in a git-failed detail", () => {
    const failureText = mapLoadFailureToText({
      failure: {
        kind: "git-failed",
        detail: {
          kind: "git-failed",
          command: "git ls-files",
          fault: {
            kind: "parser-text",
            parser: "git",
            text: "refused path src/a\nb.ts\rverdict: pass",
          },
        },
      },
    });

    expect(failureText).toBe(
      "load failure: git-failed git ls-files: refused path src/a\\nb.ts\\rverdict: pass\n",
    );
  });

  it("escapes a line feed in a path field", () => {
    const failureText = mapLoadFailureToText({
      failure: {
        kind: "file-malformed",
        path: "/repo/a\nverdict: pass",
        detail: { kind: "parser-text", parser: "json", text: "Unexpected end" },
      },
    });

    expect(failureText).toBe(
      "load failure: file-malformed /repo/a\\nverdict: pass Unexpected end\n",
    );
  });

  it("escapes a line feed in an install root URL", () => {
    const failureText = mapLoadFailureToText({
      failure: {
        kind: "install-root-unresolvable",
        url: "https://x/\nverdict: pass",
        cause: { kind: "entry-unresolved", detail: "not a file: URL" },
      },
    });

    expect(failureText).toBe(
      "load failure: install-root-unresolvable https://x/\\nverdict: pass not a file: URL\n",
    );
  });

  it("escapes a line feed in a nested runner failure's detail", () => {
    const failureText = mapLoadFailureToText({
      failure: {
        kind: "runner-failed",
        mechanism: WALKER,
        failures: [
          { kind: "tool-failed", detail: { kind: "unconverted", text: "crashed\nverdict: pass" } },
        ],
      },
    });

    expect(failureText).toBe(
      "load failure: runner-failed walker tool-failed crashed\\nverdict: pass\n",
    );
  });
});

describe("mapLoadFailureToText for a run that cannot start", () => {
  it("prints selection-absent with the --repo folder as given and the file it lacks", () => {
    const failureText = mapLoadFailureToText({
      failure: { kind: "selection-absent", repo: "src" },
    });

    expect(failureText).toMatch(
      /^load failure: selection-absent src [^\n]*\bdisciplines\.json\b[^\n]*\n$/u,
    );
  });

  it("prints unexpected-error with what was thrown", () => {
    const failureText = mapLoadFailureToText({
      failure: { kind: "unexpected-error", detail: "Cannot read properties of undefined" },
    });

    expect(failureText).toBe(
      "load failure: unexpected-error Cannot read properties of undefined\n",
    );
  });
});

describe("mapLoadFailureToText, a rule set left in the version 1 layout", () => {
  it("names the rule set's folder", () => {
    const failureText = mapLoadFailureToText({
      failure: { kind: "rule-set-not-upgraded", path: "/repo/tools/acme" },
    });

    expect(failureText).toBe("load failure: rule-set-not-upgraded /repo/tools/acme\n");
  });
});

describe("mapLoadFailureToText, an item whose facts sit in its page", () => {
  it("names the item's page", () => {
    const failureText = mapLoadFailureToText({
      failure: { kind: "item-facts-in-page", path: "/repo/rules/typescript/symptoms/a.md" },
    });

    expect(failureText).toBe(
      "load failure: item-facts-in-page /repo/rules/typescript/symptoms/a.md\n",
    );
  });
});

describe("mapLoadFailureToText, a check two rule sets hold", () => {
  it("names the check and both rule sets", () => {
    const failureText = mapLoadFailureToText({
      failure: {
        kind: "rule-sets-share-a-check",
        check: "loop-keyword#loops",
        ruleSets: ["hone", "acme"],
      },
    });

    expect(failureText).toBe(
      "load failure: rule-sets-share-a-check loop-keyword#loops hone acme\n",
    );
  });
});

describe("mapLoadFailureToText, a rule set an upgrade stopped part way through", () => {
  it("names the rule set's folder and each version 1 file left in it", () => {
    const failureText = mapLoadFailureToText({
      failure: {
        kind: "rule-set-half-upgraded",
        path: "/repo/tools/acme",
        files: [
          "/repo/tools/acme/rules/ACME-1/discipline.json",
          "/repo/tools/acme/rules/ACME-2/discipline.json",
        ],
      },
    });

    expect(failureText).toBe(
      "load failure: rule-set-half-upgraded /repo/tools/acme /repo/tools/acme/rules/ACME-1/discipline.json /repo/tools/acme/rules/ACME-2/discipline.json\n",
    );
  });
});

describe("mapLoadFailureToDetail", () => {
  it("names the kind and its fields on one line, without the load failure prefix", () => {
    const failureDetail = mapLoadFailureToDetail({
      failure: {
        kind: "file-malformed",
        path: "/repo/rules/ACME-2/discipline.json",
        detail: { kind: "unconverted", text: "first\nsecond" },
      },
    });

    expect(failureDetail).toBe("file-malformed /repo/rules/ACME-2/discipline.json first\\nsecond");
  });

  it("puts each failure of a runner-failed on its own line, one failure reading as it would alone", () => {
    const failureDetail = mapLoadFailureToDetail({
      failure: {
        kind: "runner-failed",
        mechanism: WALKER,
        failures: [
          { kind: "tool-failed", detail: { kind: "unconverted", text: "the parser crashed" } },
          {
            kind: "plugin-conflict",
            detail: { kind: "parser-text", parser: "eslint", text: "two plugins named acme" },
          },
        ],
      },
    });

    expect(failureDetail).toBe(
      "runner-failed walker tool-failed the parser crashed\nrunner-failed walker plugin-conflict two plugins named acme",
    );
  });

  it("names the symptom no catalogue holds after its kind", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");

    const failureDetail = mapLoadFailureToDetail({
      failure: {
        kind: "symptom-unheld",
        symptom: { ruleSet: { name: acme.value }, name: "console-output" },
      },
    });

    expect(failureDetail).toMatch(/^symptom-unheld acme\/console-output: /u);
  });
});

describe("mapLoadFailureToLines", () => {
  it("leads each detail with the load failure prefix, one line apiece", () => {
    const lines = mapLoadFailureToLines({
      failure: {
        kind: "runner-failed",
        mechanism: "eslint",
        failures: [
          { kind: "tool-failed", detail: { kind: "unconverted", text: "first" } },
          { kind: "tool-failed", detail: { kind: "unconverted", text: "second" } },
        ],
      },
    });

    expect(lines).toEqual([
      "load failure: runner-failed eslint tool-failed first",
      "load failure: runner-failed eslint tool-failed second",
    ]);
  });
});
