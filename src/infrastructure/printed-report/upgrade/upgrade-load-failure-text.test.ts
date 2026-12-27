import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import {
  mapUpgradeLoadFailureToDetail,
  mapUpgradeLoadFailureToLines,
  mapUpgradeLoadFailureToText,
} from "./upgrade-load-failure-text.ts";

const WALKER = "walker" as const;

describe("mapUpgradeLoadFailureToText", () => {
  it("prints records-in-both-layouts with the file, then the folder", () => {
    const failureText = mapUpgradeLoadFailureToText({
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
    const failureText = mapUpgradeLoadFailureToText({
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

  it("prints file-malformed with the version 1 file and its fault", () => {
    const failureText = mapUpgradeLoadFailureToText({
      failure: {
        kind: "file-malformed",
        path: "disciplines.json",
        detail: {
          kind: "version-one-settings",
          faults: [{ kind: "field-refused", path: ["clauses"], refusal: { kind: "missing" } }],
        },
      },
    });

    expect(failureText).toMatch(
      /^load failure: file-malformed disciplines\.json ✖ clauses\b[^\n]*\n$/u,
    );
  });

  it("prints rule-set-invalid with the version 1 file and its fault", () => {
    const failureText = mapUpgradeLoadFailureToText({
      failure: {
        kind: "rule-set-invalid",
        path: "acme/names.json",
        fault: { kind: "path-not-in-repository", file: "/elsewhere/names.json" },
      },
    });

    expect(failureText).toMatch(
      /^load failure: rule-set-invalid acme\/names\.json \/elsewhere\/names\.json [^\n]+\n$/u,
    );
  });

  it("prints a duplicate-clause failure's bare then prefixed address", () => {
    const failureText = mapUpgradeLoadFailureToText({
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

  it("prints a mechanism-not-allowed failure's address then its mechanism", () => {
    const failureText = mapUpgradeLoadFailureToText({
      failure: {
        kind: "mechanism-not-allowed",
        address: "CD-14#class-syntax",
        mechanism: WALKER,
      },
    });

    expect(failureText).toBe("load failure: mechanism-not-allowed CD-14#class-syntax walker\n");
  });

  it("prints judgement-clause-listed with its address", () => {
    const failureText = mapUpgradeLoadFailureToText({
      failure: { kind: "judgement-clause-listed", address: "CD-14#library-construction" },
    });

    expect(failureText).toMatch(
      /^load failure: judgement-clause-listed CD-14#library-construction: [^\n]+\n$/u,
    );
  });

  it("prints runner-missing with its mechanism", () => {
    const failureText = mapUpgradeLoadFailureToText({
      failure: { kind: "runner-missing", mechanism: WALKER },
    });

    expect(failureText).toBe("load failure: runner-missing walker\n");
  });

  it("prints runner-failed with its engine and the runner failure's kind and fields", () => {
    const file = createRepoPath("src/a.ts");
    assert(file.outcome === "ok");

    const failureText = mapUpgradeLoadFailureToText({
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

    const failureText = mapUpgradeLoadFailureToText({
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

  it("escapes a line feed in a nested runner failure's detail", () => {
    const failureText = mapUpgradeLoadFailureToText({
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

  it("prints selection-absent with the --repo folder as given and the file it lacks", () => {
    const failureText = mapUpgradeLoadFailureToText({
      failure: { kind: "selection-absent", repo: "src" },
    });

    expect(failureText).toMatch(
      /^load failure: selection-absent src [^\n]*\bdisciplines\.json\b[^\n]*\n$/u,
    );
  });

  it.each([
    {
      kind: "unknown-discipline",
      printed: "load failure: unknown-discipline CD-14#class-syntax\n",
    },
    { kind: "unknown-clause", printed: "load failure: unknown-clause CD-14#class-syntax\n" },
    {
      kind: "judgement-clause-selected",
      printed: "load failure: judgement-clause-selected CD-14#class-syntax\n",
    },
  ] as const)("prints $kind with its address", ({ kind, printed }) => {
    const failureText = mapUpgradeLoadFailureToText({
      failure: { kind, address: "CD-14#class-syntax" },
    });

    expect(failureText).toBe(printed);
  });

  it("prints piece-missing with its address then its mechanism", () => {
    const failureText = mapUpgradeLoadFailureToText({
      failure: { kind: "piece-missing", address: "CD-14#class-syntax", mechanism: WALKER },
    });

    expect(failureText).toBe("load failure: piece-missing CD-14#class-syntax walker\n");
  });

  it("prints a kind both versions know as the check prints it", () => {
    const printed = mapUpgradeLoadFailureToText({
      failure: { kind: "file-unreadable", path: "hone.config.json", detail: "EACCES" },
    });

    expect(printed).toBe("load failure: file-unreadable hone.config.json EACCES\n");
  });
});

describe("mapUpgradeLoadFailureToDetail", () => {
  it("puts each failure of a runner-failed on its own line, one failure reading as it would alone", () => {
    const failureDetail = mapUpgradeLoadFailureToDetail({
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

  it("prints a kind both versions know as the check prints it", () => {
    const printed = mapUpgradeLoadFailureToDetail({
      failure: { kind: "file-unreadable", path: "hone.config.json", detail: "EACCES" },
    });

    expect(printed).toBe("file-unreadable hone.config.json EACCES");
  });
});

describe("mapUpgradeLoadFailureToLines", () => {
  it("leads each detail with the load failure prefix, one line apiece", () => {
    const lines = mapUpgradeLoadFailureToLines({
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

  it("prints a kind both versions know as the check prints it", () => {
    const printed = mapUpgradeLoadFailureToLines({
      failure: { kind: "file-unreadable", path: "hone.config.json", detail: "EACCES" },
    });

    expect(printed).toEqual(["load failure: file-unreadable hone.config.json EACCES"]);
  });
});
