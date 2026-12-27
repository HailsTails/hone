import { describe, expect, it } from "vitest";

import { CHECK_ADDRESS_FORM } from "../../../domain/language-layer/check-address-text.ts";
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

  it.each([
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
  ] as const)("gives $detail.kind with the data it carries", ({ detail, carried }) => {
    const text = mapMalformedDetailToText({ detail });

    expect(text).toMatch(carried);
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
        kind: "version-two-names",
        faults: [{ kind: "field-refused", path: [], refusal: { kind: "missing" } }],
      },
    });

    expect(text).toMatch(/^✖ \w[^\n]*$/u);
  });

  it("names the type a field must be of", () => {
    const text = mapMalformedDetailToText({
      detail: {
        kind: "version-two-names",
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
          kind: "version-two-names",
          faults: [{ kind: "field-refused", path: ["clauses"], refusal: { kind, minimum: 7 } }],
        },
      });

      expect(text).toMatch(/^✖ clauses\b.*\b7\b/u);
    },
  );

  it("lists each value a field may hold, telling a number from text", () => {
    const text = mapMalformedDetailToText({
      detail: {
        kind: "version-two-names",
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
        kind: "version-two-names",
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

  it.each([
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
  ] as const)("gives the item fault $fault.kind with the data it carries", ({ fault, carried }) => {
    const text = mapMalformedDetailToText({ detail: { kind: "item", fault } });

    expect(text).toMatch(carried);
  });
});
