import { assert, describe, expect, it } from "vitest";

import { CHECK_ADDRESS_FORM } from "../../../domain/language-layer/check-address-text.ts";
import type { ItemFault } from "../../../domain/language-layer/item-fault.ts";
import type { MalformedDetail } from "../../../domain/report/malformed-detail.ts";
import { CLAUSE_ADDRESS_FORM } from "../../../domain/rule-set/clause-address.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import { mapMalformedDetailToText } from "./malformed-detail-text.ts";

describe("mapMalformedDetailToText", () => {
  it("gives a parser's own words as they are", () => {
    const text = mapMalformedDetailToText({
      detail: { kind: "parser-text", parser: "json", text: "Unexpected token } in JSON" },
    });

    expect(text).toBe("Unexpected token } in JSON");
  });

  it("gives words that no typed case carries yet as they are", () => {
    const text = mapMalformedDetailToText({
      detail: { kind: "unconverted", text: "form a names unregistered check b#c" },
    });

    expect(text).toBe("form a names unregistered check b#c");
  });

  it.each<{ readonly detail: MalformedDetail; readonly carried: RegExp }>([
    {
      detail: { kind: "checks-unrun", checks: ["rebinding#test-body", "loop-keyword#loops"] },
      carried: /\brebinding#test-body, loop-keyword#loops$/u,
    },
    {
      detail: { kind: "form-check-unregistered", form: "a-let", check: "rebinding#test-body" },
      carried: /\ba-let\b.*\brebinding#test-body\b/u,
    },
    {
      detail: {
        kind: "piece-declaration-refused",
        check: "ambient-randomness#direct-call",
        fields: [
          {
            kind: "field-refused",
            path: ["checkSettings", "edition"],
            refusal: { kind: "setting-reserved-for-editions" },
          },
        ],
      },
      carried: /\bambient-randomness#direct-call\b[^\n]*✖ checkSettings\.edition\b/u,
    },
    {
      detail: {
        kind: "examples-shared-without-form",
        check: "rebinding#test-body",
        owner: "branch-in-a-test#test-body",
      },
      carried: /^rebinding#test-body\b.*\bbranch-in-a-test#test-body\b/u,
    },
    {
      detail: {
        kind: "check-examples",
        faults: [
          { kind: "field-refused", path: ["allow", 2], refusal: { kind: "missing" } },
          { kind: "shared-example-without-check", example: "a-branch" },
        ],
      },
      carried: /^✖ allow\.2\b[^\n]*\n✖ [^\n]*\ba-branch\b[^\n]*$/u,
    },
  ])("gives $detail.kind with the data it carries", ({ detail, carried }) => {
    const text = mapMalformedDetailToText({ detail });

    expect(text).toMatch(carried);
  });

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

    const text = mapMalformedDetailToText({
      detail: {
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
    });

    expect(text).toMatch(
      /^✖ clauses\.0\.review\b[^\n]*\n✖ "CD-9 ninth"[^\n]*\n✖ CD-1#first\b[^\n]* "loops"[^\n]*\n✖ loop-keyword#loops\b[^\n]*\n✖ CD-2#second\b[^\n]*\n✖ CD-3#third\b[^\n]*\n✖ CD-4#fourth\b[^\n]*\n✖ acme\/CD-5#fifth\b[^\n]*$/u,
    );
  });

  it("gives each fault of a version 1 records file a line of its own, in order, with the data it carries", () => {
    const text = mapMalformedDetailToText({
      detail: {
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
    });

    expect(text).toMatch(
      /^✖ exceptions\.3\.reason\b[^\n]*\n✖ exceptions\.5\b[^\n]*\bfile-carve-out\b[^\n]* CD-19#boundaries\b[^\n]* held\/file-carve-outs\/cd-19\.json\n✖ [^\n]*\bconfig\/held\b[^\n]*\bfirst-folder, second-folder\b[^\n]*<discipline>\.json5\b[^\n]*$/u,
    );
  });

  it("gives each fault of a catalogue a line of its own, in order", () => {
    const text = mapMalformedDetailToText({
      detail: {
        kind: "catalogue",
        faults: [
          { kind: "name-unheld", listing: "rules", name: "one-place-decides" },
          { kind: "record-kind-missing", recordKind: "debt" },
        ],
      },
    });

    expect(text).toMatch(/^✖ rules\b[^\n]*\bone-place-decides\b[^\n]*\n✖ [^\n]*\bdebt\b[^\n]*$/u);
  });

  it("gives each fault of the version 2 names a line of its own, in order, with the data it carries", () => {
    const text = mapMalformedDetailToText({
      detail: {
        kind: "version-two-names",
        faults: [
          { kind: "field-refused", path: ["rules"], refusal: { kind: "missing" } },
          { kind: "clause-key-malformed", clause: "console calls" },
          { kind: "check-named-twice", check: "direct-console#console-calls" },
          { kind: "case-misnamed", name: "two-ports", title: "Uses 2 ports", titled: "uses-2" },
          { kind: "point-unowed", symptom: "late-guard", case: "checks-first", point: "fail-fast" },
        ],
      },
    });

    expect(text).toMatch(
      /^✖ rules\b[^\n]*\n✖ "console calls"[^\n]*\n✖ direct-console#console-calls\b[^\n]*\n✖ [^\n]*\btwo-ports\b[^\n]*\n✖ [^\n]*\blate-guard\b[^\n]*$/u,
    );
  });

  it("gives each refused field a line of its own, in order, naming the field", () => {
    const text = mapMalformedDetailToText({
      detail: {
        kind: "fields-refused",
        fields: [
          { kind: "field-refused", path: ["version"], refusal: { kind: "missing" } },
          {
            kind: "field-refused",
            path: ["name"],
            refusal: { kind: "wrong-type", type: "string" },
          },
        ],
      },
    });

    expect(text).toMatch(/^✖ version\b[^\n]*\n✖ name\b.* string$/u);
  });

  it("says something for a refusal of the whole file, which has no field to name", () => {
    const text = mapMalformedDetailToText({
      detail: {
        kind: "version-one-names",
        faults: [{ kind: "field-refused", path: [], refusal: { kind: "missing" } }],
      },
    });

    expect(text).toMatch(/^✖ \w[^\n]*$/u);
  });

  it("names the type a field must be of", () => {
    const text = mapMalformedDetailToText({
      detail: {
        kind: "version-one-names",
        faults: [
          {
            kind: "field-refused",
            path: ["clauses"],
            refusal: { kind: "wrong-type", type: "array" },
          },
        ],
      },
    });

    expect(text).toMatch(/^✖ clauses\b.* array$/u);
  });

  it.each(["text-too-short", "list-too-short"] as const)(
    "gives the least a field may hold when it is refused as %s",
    (kind) => {
      const text = mapMalformedDetailToText({
        detail: {
          kind: "version-one-names",
          faults: [{ kind: "field-refused", path: ["clauses"], refusal: { kind, minimum: 7 } }],
        },
      });

      expect(text).toMatch(/^✖ clauses\b.*\b7\b/u);
    },
  );

  it("lists each value a field may hold, telling a number from text", () => {
    const text = mapMalformedDetailToText({
      detail: {
        kind: "version-one-names",
        faults: [
          {
            kind: "field-refused",
            path: ["version"],
            refusal: { kind: "value-not-allowed", allowed: [1, "2"] },
          },
        ],
      },
    });

    expect(text).toMatch(/^✖ version\b.* 1 .*"2"$/u);
  });

  it("shows the form of a clause address beside text that is not one", () => {
    const text = mapMalformedDetailToText({
      detail: {
        kind: "version-one-names",
        faults: [{ kind: "clause-address-malformed", clause: "CD-9 ninth" }],
      },
    });

    expect(text).toContain(CLAUSE_ADDRESS_FORM);
  });

  it("shows the form of a check address beside text that is not one", () => {
    const first = createClauseAddress("CD-1#first");
    assert(first.outcome === "ok");

    const text = mapMalformedDetailToText({
      detail: {
        kind: "version-one-names",
        faults: [{ kind: "check-address-malformed", clause: first.value, check: "loops" }],
      },
    });

    expect(text).toContain(CHECK_ADDRESS_FORM);
  });

  it("gives a pattern refusal's setting, entry and the regular-expression parser's words", () => {
    const text = mapMalformedDetailToText({
      detail: {
        kind: "check-setting-refused",
        check: "loop-keyword#loops",
        refusal: {
          kind: "not-a-pattern",
          setting: "trackerPatterns",
          entry: "(",
          engine: { kind: "parser-text", parser: "regular-expression", text: "unterminated group" },
        },
      },
    });

    expect(text).toMatch(/trackerPatterns.*"\(".*unterminated group/u);
  });

  it("gives a text list refusal's check and setting", () => {
    const text = mapMalformedDetailToText({
      detail: {
        kind: "check-setting-refused",
        check: "loop-keyword#loops",
        refusal: { kind: "not-a-text-list", setting: "markers" },
      },
    });

    expect(text).toMatch(/\bloop-keyword#loops\b.*\bmarkers\b/u);
  });

  it("gives a declaration whose kind disagrees with its implementation's, with both kinds", () => {
    const text = mapMalformedDetailToText({
      detail: {
        kind: "setting-declaration-refused",
        check: "loop-keyword#loops",
        refusal: {
          kind: "kind-disagrees",
          setting: "markers",
          declared: "text-list",
          implementation: "pattern-list",
        },
      },
    });

    expect(text).toMatch(/\bloop-keyword#loops\b.*\bmarkers\b.*\btext-list\b.*\bpattern-list\b/u);
  });

  it("gives a list declaration that lists choices, with its kind", () => {
    const text = mapMalformedDetailToText({
      detail: {
        kind: "setting-declaration-refused",
        check: "loop-keyword#loops",
        refusal: { kind: "choices-on-a-list", setting: "markers", settingKind: "pattern-list" },
      },
    });

    expect(text).toMatch(/\bloop-keyword#loops\b.*\bmarkers\b.*\bpattern-list\b/u);
  });

  it("gives a refused default with the refusal of its value", () => {
    const text = mapMalformedDetailToText({
      detail: {
        kind: "setting-declaration-refused",
        check: "loop-keyword#loops",
        refusal: {
          kind: "default-refused",
          refusal: {
            kind: "not-a-pattern",
            setting: "trackerPatterns",
            entry: "(",
            engine: {
              kind: "parser-text",
              parser: "regular-expression",
              text: "unterminated group",
            },
          },
        },
      },
    });

    expect(text).toMatch(/\bloop-keyword#loops\b.*\btrackerPatterns\b.*"\(".*unterminated group/u);
  });

  it("shows the form of a check address for a field that is not one", () => {
    const text = mapMalformedDetailToText({
      detail: {
        kind: "version-one-names",
        faults: [
          {
            kind: "field-refused",
            path: ["check"],
            refusal: { kind: "text-misformed", form: "check-address" },
          },
        ],
      },
    });

    expect(text).toContain(CHECK_ADDRESS_FORM);
  });

  it("gives each refused field of an item's facts a line of its own, in order, at its path", () => {
    const text = mapMalformedDetailToText({
      detail: {
        kind: "item",
        fault: {
          kind: "facts-refused",
          fields: [
            {
              kind: "field-refused",
              path: ["examples", 3, "anchor"],
              refusal: { kind: "missing" },
            },
            {
              kind: "field-refused",
              path: ["lenses"],
              refusal: { kind: "list-too-short", minimum: 7 },
            },
          ],
        },
      },
    });

    expect(text).toMatch(/^✖ examples\.3\.anchor\b[^\n]*\n✖ lenses\b[^\n]*\b7\b[^\n]*$/u);
  });

  it("gives each fault of a settings file a line of its own, in order", () => {
    const text = mapMalformedDetailToText({
      detail: {
        kind: "settings-file",
        faults: [
          { kind: "field-refused", path: [], refusal: { kind: "missing" } },
          { kind: "layer-named-twice", layer: "core" },
        ],
      },
    });

    expect(text).toMatch(/^✖ the whole file\b[^\n]*\n✖ [^\n]*\bcore\b[^\n]*$/u);
  });

  it("gives each fault of the version 1 settings a line of its own, in order", () => {
    const text = mapMalformedDetailToText({
      detail: {
        kind: "version-one-settings",
        faults: [
          { kind: "field-refused", path: [], refusal: { kind: "missing" } },
          { kind: "assessment-unknown", concern: "lint", taken: ["forfeiture"] },
        ],
      },
    });

    expect(text).toMatch(/^✖ the whole file\b[^\n]*\n✖ [^\n]*\blint\b[^\n]*$/u);
  });

  it.each<{ readonly fault: ItemFault; readonly carried: RegExp }>([
    { fault: { kind: "title-missing" }, carried: /^\w[^\n]*$/u },
    { fault: { kind: "fence-unclosed" }, carried: /^\w[^\n]*$/u },
    { fault: { kind: "facts-block-missing" }, carried: /^\w[^\n]*$/u },
    { fault: { kind: "text-above-facts" }, carried: /^\w[^\n]*$/u },
    { fault: { kind: "outside-item-folders" }, carried: /^\w[^\n]*$/u },
    { fault: { kind: "item-name-malformed", name: "Bad Name" }, carried: /Bad Name/u },
    { fault: { kind: "record-kind-unknown", name: "lien" }, carried: /\blien\b/u },
    { fault: { kind: "symptom-folder-malformed", folder: "Bad Symptom" }, carried: /Bad Symptom/u },
    { fault: { kind: "recipe-folder-malformed", folder: "Bad Recipe" }, carried: /Bad Recipe/u },
    { fault: { kind: "page-missing", page: "loops.md" }, carried: /\bloops\.md\b/u },
    { fault: { kind: "facts-file-missing", facts: "loops.json" }, carried: /\bloops\.json\b/u },
    { fault: { kind: "facts-in-both-files", facts: "loops.json" }, carried: /\bloops\.json\b/u },
    {
      fault: { kind: "check-unheld", check: "loop-keyword#loops" },
      carried: /\bloop-keyword#loops\b/u,
    },
    {
      fault: { kind: "recipe-unheld", recipe: "guard-clauses", example: "an-else" },
      carried: /example an-else\b.*\bguard-clauses\b/u,
    },
    { fault: { kind: "example-held-twice", example: "an-else" }, carried: /\ban-else\b/u },
    {
      fault: { kind: "example-page-differs", example: "an-else", page: "seam/return.md" },
      carried: /example an-else\b.*\bseam\/return\.md\b/u,
    },
    {
      fault: { kind: "example-heading-differs", example: "an-else", heading: "Edited" },
      carried: /example an-else\b.*"Edited"/u,
    },
  ])("gives the item fault $fault.kind with the data it carries", ({ fault, carried }) => {
    const text = mapMalformedDetailToText({ detail: { kind: "item", fault } });

    expect(text).toMatch(carried);
  });
});
