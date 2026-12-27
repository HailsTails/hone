import { assert, describe, expect, it } from "vitest";

import type { InvalidRecord } from "../../../domain/records/discipline-exceptions/exception-record.ts";
import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { mapInvalidRecordToLine } from "./invalid-record-text.ts";

describe("mapInvalidRecordToLine", () => {
  it.each<{ readonly problem: InvalidRecord["problem"]; readonly carried: RegExp }>([
    {
      problem: { kind: "clause-unparseable", clause: "CD-9 ninth" },
      carried: /: clause-unparseable\. "CD-9 ninth" [^\n]+$/u,
    },
    { problem: { kind: "file-not-repo-path", file: "../a.ts" }, carried: /: file-not-repo-path$/u },
    {
      problem: {
        kind: "evidence-refused",
        fields: [
          { kind: "field-refused", path: ["reason"], refusal: { kind: "missing" } },
          {
            kind: "field-refused",
            path: ["provenance", "permission"],
            refusal: { kind: "key-not-allowed" },
          },
        ],
      },
      carried: /: evidence-refused\. reason [^;\n]+; provenance\.permission [^;\n]+$/u,
    },
    {
      problem: {
        kind: "why-chain-refused",
        judged: "as-stated",
        faults: [{ kind: "owner-missing" }, { kind: "root-evidence-missing" }],
      },
      carried: /: why-chain-refused\. whyChain\.owner\b[^;\n]*; whyChain\.rootCheck\b[^\n]*$/u,
    },
    {
      problem: {
        kind: "why-chain-refused",
        judged: "as-new-or-edited",
        faults: [{ kind: "owner-missing" }],
      },
      carried:
        /: why-chain-refused\. [^\n]*\bdocs\/why-chain-contract\.md\b[^\n]*\. whyChain\.owner\b[^\n]*$/u,
    },
    {
      problem: {
        kind: "import-unverified",
        imported: "authorised-location",
        refusal: {
          kind: "source-not-listing",
          source: "old/cd-2.json#3",
          file: "src/held.ts",
          listing: "current/cd-5.json",
        },
      },
      carried:
        /: import-unverified\. [^\n]*\bprovenance\b[^\n]* old\/cd-2\.json#3 [^\n]* src\/held\.ts [^\n]* current\/cd-5\.json: [^\n]*\bwhyChain$/u,
    },
    {
      problem: {
        kind: "import-unverified",
        imported: "file-carve-out",
        refusal: { kind: "edited" },
      },
      carried: /: import-unverified\. [^:\n]+: [^\n]*\bwhyChain\b[^\n]*\bprovenance\b[^\n]*$/u,
    },
  ])("names the entry of a $problem.kind record and what it carries", ({ problem, carried }) => {
    const file = createRepoPath("hone/file-carve-outs/cd-6.json");
    assert(file.outcome === "ok");

    const line = mapInvalidRecordToLine({
      invalid: { place: { layout: "split", file: file.value, index: 4 }, problem },
    });

    expect(line).toMatch(/^hone\/file-carve-outs\/cd-6\.json entry 4: /u);
    expect(line).toMatch(carried);
  });
});
