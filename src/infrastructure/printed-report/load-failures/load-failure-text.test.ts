import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { createRuleSetName } from "../../../domain/rule-set/create-rule-set-name.ts";
import { loadFailureDetail, loadFailureText } from "./load-failure-text.ts";

const WALKER = "walker" as const;

describe("loadFailureText", () => {
  it("prints records-in-both-layouts with the file, the folder and that only one layout is read", () => {
    const failureText = loadFailureText({
      failure: {
        kind: "records-in-both-layouts",
        path: "discipline-exceptions.json",
        folder: "discipline-exceptions",
      },
    });

    expect(failureText).toBe(
      "load failure: records-in-both-layouts discipline-exceptions.json discipline-exceptions: Hone reads exception records from one layout; keep each record in one of them and remove the other\n",
    );
  });

  it("prints records-unsplittable with the file and why", () => {
    const failureText = loadFailureText({
      failure: {
        kind: "records-unsplittable",
        path: "discipline-exceptions.json",
        detail: "exceptions[1] names no discipline",
      },
    });

    expect(failureText).toBe(
      "load failure: records-unsplittable discipline-exceptions.json exceptions[1] names no discipline\n",
    );
  });

  it("prints an untracked ESLint config root with what the entry must be", () => {
    const root = createRepoPath("packages/Web");
    assert(root.outcome === "ok");

    const failureText = loadFailureText({
      failure: { kind: "config-root-untracked", root: root.value },
    });

    expect(failureText).toBe(
      "load failure: config-root-untracked packages/Web: an eslintConfigRoots entry is a folder git tracks files under outside every excluded path, spelled exactly as git spells it; fix or remove it in hone.config.json\n",
    );
  });
  it("prints one line naming the kind and its detail", () => {
    const failureText = loadFailureText({
      failure: { kind: "git-failed", detail: "git ls-files: not a git repository" },
    });

    expect(failureText).toBe("load failure: git-failed git ls-files: not a git repository\n");
  });

  it("prints a file failure's path then its detail", () => {
    const failureText = loadFailureText({
      failure: { kind: "file-unreadable", path: "/repo/disciplines.json", detail: "EACCES" },
    });

    expect(failureText).toBe("load failure: file-unreadable /repo/disciplines.json EACCES\n");
  });

  it("prints a duplicate-clause failure's bare then prefixed address", () => {
    const failureText = loadFailureText({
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
    const failureText = loadFailureText({
      failure: { kind: "rule-set-name-collision", name: "acme", other: "acme-x" },
    });

    expect(failureText).toBe("load failure: rule-set-name-collision acme acme-x\n");
  });

  it("prints a mechanism-not-allowed failure's address then its mechanism", () => {
    const failureText = loadFailureText({
      failure: {
        kind: "mechanism-not-allowed",
        address: "CD-14#class-syntax",
        mechanism: WALKER,
      },
    });

    expect(failureText).toBe("load failure: mechanism-not-allowed CD-14#class-syntax walker\n");
  });

  it("prints judgement-clause-listed with its address and that judgement clauses are left out of clauses", () => {
    const failureText = loadFailureText({
      failure: { kind: "judgement-clause-listed", address: "CD-14#library-construction" },
    });

    expect(failureText).toBe(
      "load failure: judgement-clause-listed CD-14#library-construction: a judgement clause is enforced by review and is left out of clauses, adopted or not; remove it\n",
    );
  });

  it("prints runner-missing with its mechanism", () => {
    const failureText = loadFailureText({ failure: { kind: "runner-missing", mechanism: WALKER } });

    expect(failureText).toBe("load failure: runner-missing walker\n");
  });

  it("prints the found version of an unsupported version as JSON", () => {
    const failureText = loadFailureText({
      failure: { kind: "unsupported-version", path: "/repo/disciplines.json", found: "1" },
    });

    expect(failureText).toBe('load failure: unsupported-version /repo/disciplines.json "1"\n');
  });

  it("prints runner-failed with its mechanism and the runner failure's kind and fields", () => {
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");

    const failureText = loadFailureText({
      failure: {
        kind: "runner-failed",
        mechanism: WALKER,
        failure: { kind: "file-unparseable", file: file.value, detail: "unexpected token" },
      },
    });

    expect(failureText).toBe(
      "load failure: runner-failed walker file-unparseable src/a.ts unexpected token\n",
    );
  });

  it("escapes a line feed and a carriage return in a git-failed detail", () => {
    const failureText = loadFailureText({
      failure: { kind: "git-failed", detail: "refused path src/a\nb.ts\rverdict: pass" },
    });

    expect(failureText).toBe(
      "load failure: git-failed refused path src/a\\nb.ts\\rverdict: pass\n",
    );
  });

  it("escapes a line feed in a path field", () => {
    const failureText = loadFailureText({
      failure: {
        kind: "file-malformed",
        path: "/repo/a\nverdict: pass",
        detail: "Unexpected end",
      },
    });

    expect(failureText).toBe(
      "load failure: file-malformed /repo/a\\nverdict: pass Unexpected end\n",
    );
  });

  it("escapes a line feed in an install root URL", () => {
    const failureText = loadFailureText({
      failure: {
        kind: "install-root-unresolvable",
        url: "https://x/\nverdict: pass",
        detail: "not a file: URL",
      },
    });

    expect(failureText).toBe(
      "load failure: install-root-unresolvable https://x/\\nverdict: pass not a file: URL\n",
    );
  });

  it("escapes a line feed in a nested runner failure's detail", () => {
    const failureText = loadFailureText({
      failure: {
        kind: "runner-failed",
        mechanism: WALKER,
        failure: { kind: "tool-failed", detail: "crashed\nverdict: pass" },
      },
    });

    expect(failureText).toBe(
      "load failure: runner-failed walker tool-failed crashed\\nverdict: pass\n",
    );
  });
});

describe("loadFailureText for a run that cannot start", () => {
  it("prints selection-absent with the --repo folder as given and where disciplines.json belongs", () => {
    const failureText = loadFailureText({ failure: { kind: "selection-absent", repo: "src" } });

    expect(failureText).toBe(
      "load failure: selection-absent src holds no disciplines.json; give the folder that holds it, usually the repository root\n",
    );
  });

  it("prints unexpected-error with what was thrown", () => {
    const failureText = loadFailureText({
      failure: { kind: "unexpected-error", detail: "Cannot read properties of undefined" },
    });

    expect(failureText).toBe(
      "load failure: unexpected-error Cannot read properties of undefined\n",
    );
  });
});

describe("loadFailureText, a rule set left in the version 1 layout", () => {
  it("names the rule set's folder", () => {
    const failureText = loadFailureText({
      failure: { kind: "rule-set-not-upgraded", path: "/repo/tools/acme" },
    });

    expect(failureText).toBe("load failure: rule-set-not-upgraded /repo/tools/acme\n");
  });
});

describe("loadFailureText, an item whose facts sit in its page", () => {
  it("names the item's page", () => {
    const failureText = loadFailureText({
      failure: { kind: "item-facts-in-page", path: "/repo/rules/typescript/symptoms/a.md" },
    });

    expect(failureText).toBe(
      "load failure: item-facts-in-page /repo/rules/typescript/symptoms/a.md\n",
    );
  });
});

describe("loadFailureText, a check two rule sets hold", () => {
  it("names the check and both rule sets", () => {
    const failureText = loadFailureText({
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

describe("loadFailureText, a rule set an upgrade stopped part way through", () => {
  it("names the rule set's folder and each version 1 file left in it", () => {
    const failureText = loadFailureText({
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

describe("loadFailureDetail", () => {
  it("names the kind and its fields on one line, without the load failure prefix", () => {
    const failureDetail = loadFailureDetail({
      failure: {
        kind: "rule-set-invalid",
        path: "/repo/rules/ACME-2/discipline.json",
        detail: "first\nsecond",
      },
    });

    expect(failureDetail).toBe(
      "rule-set-invalid /repo/rules/ACME-2/discipline.json first\\nsecond",
    );
  });

  it("prints a symptom no catalogue holds as the disagreement between the catalogue and the records", () => {
    const acme = createRuleSetName("acme");
    assert(acme.outcome === "ok");

    const failureDetail = loadFailureDetail({
      failure: {
        kind: "symptom-unheld",
        symptom: { ruleSet: { name: acme.value }, name: "console-output" },
      },
    });

    expect(failureDetail).toBe(
      "acme/console-output: the catalogue and the records disagree, since a check, sighting or record names this symptom and no catalogue holds it",
    );
  });
});
