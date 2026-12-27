import { assert, describe, expect, it } from "vitest";

import { CHECK_ADDRESS_FORM } from "../../../domain/language-layer/check-address-text.ts";
import { CLAUSE_ADDRESS_FORM } from "../../../domain/rule-set/upgrade/clause-address.ts";
import { createClauseAddress } from "../../../domain/rule-set/upgrade/create-clause-address.ts";
import { mapFailureToText } from "../load-failures/failure-fields-table.ts";
import {
  VERSION_ONE_MALFORMED_DETAIL_FIELDS,
  VERSION_ONE_NAMES_MALFORMED_FIELDS,
} from "./version-one-malformed-detail-fields.ts";

describe("VERSION_ONE_MALFORMED_DETAIL_FIELDS", () => {
  it("gives each fault of a version 1 records file a line of its own, in order, with the data it carries", () => {
    const text = mapFailureToText({
      table: VERSION_ONE_MALFORMED_DETAIL_FIELDS,
      wording: {
        failure: {
          kind: "exceptions-file",
          faults: [
            {
              kind: "field-refused",
              path: ["exceptions", 3, "reason"],
              refusal: { kind: "missing" },
            },
            {
              kind: "record-misplaced",
              index: 5,
              record: "file-carve-out",
              clause: "CD-19#boundaries",
              belongsIn: "held/file-carve-outs/cd-19.json",
            },
            {
              kind: "outside-record-folders",
              exceptionsFolder: "config/held",
              recordFolders: ["first-folder", "second-folder"],
              extension: ".json5",
            },
          ],
        },
      },
    });

    expect(text).toMatch(
      /^✖ exceptions\.3\.reason\b[^\n]*\n✖ exceptions\.5\b[^\n]*\bfile-carve-out\b[^\n]* CD-19#boundaries\b[^\n]* held\/file-carve-outs\/cd-19\.json\n✖ [^\n]*\bconfig\/held\b[^\n]*\bfirst-folder, second-folder\b[^\n]*<discipline>\.json5\b[^\n]*$/u,
    );
  });

  it("gives each fault of the version 1 settings a line of its own, in order", () => {
    const text = mapFailureToText({
      table: VERSION_ONE_MALFORMED_DETAIL_FIELDS,
      wording: {
        failure: {
          kind: "version-one-settings",
          faults: [
            { kind: "field-refused", path: [], refusal: { kind: "missing" } },
            { kind: "assessment-unknown", concern: "lint", taken: ["forfeiture"] },
          ],
        },
      },
    });

    expect(text).toMatch(/^✖ the whole file\b[^\n]*\n✖ [^\n]*\blint\b[^\n]*$/u);
  });

  it("gives each fault of the version 2 names a line of its own, in order, with the data it carries", () => {
    const text = mapFailureToText({
      table: VERSION_ONE_MALFORMED_DETAIL_FIELDS,
      wording: {
        failure: {
          kind: "version-two-names",
          faults: [
            { kind: "field-refused", path: ["rules"], refusal: { kind: "missing" } },
            { kind: "clause-key-malformed", clause: "console calls" },
            { kind: "check-named-twice", check: "direct-console#console-calls" },
            { kind: "case-misnamed", name: "two-ports", title: "Uses 2 ports", titled: "uses-2" },
            {
              kind: "point-unowed",
              symptom: "late-guard",
              case: "checks-first",
              point: "fail-fast",
            },
          ],
        },
      },
    });

    expect(text).toMatch(
      /^✖ rules\b[^\n]*\n✖ "console calls"[^\n]*\n✖ direct-console#console-calls\b[^\n]*\n✖ [^\n]*\btwo-ports\b[^\n]*\n✖ [^\n]*\blate-guard\b[^\n]*$/u,
    );
  });
});

describe("VERSION_ONE_NAMES_MALFORMED_FIELDS", () => {
  it("gives each fault of the version 1 names a line of its own, in order, with the data it carries", () => {
    const first = createClauseAddress("CD-1#first");
    assert(first.outcome === "ok");
    const second = createClauseAddress("CD-2#second");
    assert(second.outcome === "ok");
    const third = createClauseAddress("CD-3#third");
    assert(third.outcome === "ok");
    const fourth = createClauseAddress("CD-4#fourth");
    assert(fourth.outcome === "ok");
    const fifth = createClauseAddress("acme/CD-5#fifth");
    assert(fifth.outcome === "ok");

    const text = mapFailureToText({
      table: VERSION_ONE_NAMES_MALFORMED_FIELDS,
      wording: {
        failure: {
          kind: "version-one-names",
          faults: [
            { kind: "field-refused", path: ["clauses", 0, "review"], refusal: { kind: "missing" } },
            { kind: "clause-address-malformed", clause: "CD-9 ninth" },
            { kind: "check-address-malformed", clause: first.value, check: "loops" },
            { kind: "check-named-twice", check: "loop-keyword#loops" },
            { kind: "clause-listed-twice", clause: second.value },
            { kind: "check-without-anchor", clause: third.value },
            { kind: "anchor-without-check", clause: fourth.value },
            { kind: "clause-of-another-rule-set", clause: fifth.value },
          ],
        },
      },
    });

    expect(text).toMatch(
      /^✖ clauses\.0\.review\b[^\n]*\n✖ "CD-9 ninth"[^\n]*\n✖ CD-1#first\b[^\n]* "loops"[^\n]*\n✖ loop-keyword#loops\b[^\n]*\n✖ CD-2#second\b[^\n]*\n✖ CD-3#third\b[^\n]*\n✖ CD-4#fourth\b[^\n]*\n✖ acme\/CD-5#fifth\b[^\n]*$/u,
    );
  });

  it("shows the form of a clause address beside text that is not one", () => {
    const text = mapFailureToText({
      table: VERSION_ONE_NAMES_MALFORMED_FIELDS,
      wording: {
        failure: {
          kind: "version-one-names",
          faults: [{ kind: "clause-address-malformed", clause: "CD-9 ninth" }],
        },
      },
    });

    expect(text).toContain(CLAUSE_ADDRESS_FORM);
  });

  it("shows the form of a check address beside text that is not one", () => {
    const first = createClauseAddress("CD-1#first");
    assert(first.outcome === "ok");

    const text = mapFailureToText({
      table: VERSION_ONE_NAMES_MALFORMED_FIELDS,
      wording: {
        failure: {
          kind: "version-one-names",
          faults: [{ kind: "check-address-malformed", clause: first.value, check: "loops" }],
        },
      },
    });

    expect(text).toContain(CHECK_ADDRESS_FORM);
  });
});
