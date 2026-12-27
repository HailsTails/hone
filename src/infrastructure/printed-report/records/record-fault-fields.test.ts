import { describe, expect, it } from "vitest";

import type { RecordFault } from "../../../domain/records/hone-records/hone-record.ts";
import { mapFaultsToText } from "./record-fault-fields.ts";

describe("mapFaultsToText", () => {
  it.each<{ readonly fault: RecordFault; readonly given: RegExp }>([
    {
      fault: { kind: "field-refused", path: ["held"], refusal: { kind: "missing" } },
      given: /^held /u,
    },
    {
      fault: { kind: "field-refused", path: [], refusal: { kind: "missing" } },
      given: /^record /u,
    },
    { fault: { kind: "whys-not-five" }, given: /^whyChain\.whys /u },
    { fault: { kind: "question-missing", position: 3 }, given: /^whyChain\.whys\.3\.why /u },
    { fault: { kind: "answer-missing", position: 3 }, given: /^whyChain\.whys\.3\.because /u },
    { fault: { kind: "evidence-missing", position: 3 }, given: /^whyChain\.whys\.3\.evidence /u },
    { fault: { kind: "evidence-unlocated", position: 3 }, given: /^whyChain\.whys\.3\.evidence /u },
    { fault: { kind: "root-cause-missing" }, given: /^whyChain\.rootCause /u },
    { fault: { kind: "root-cause-restates-the-exception" }, given: /^whyChain\.rootCause /u },
    { fault: { kind: "root-evidence-missing" }, given: /^whyChain\.rootEvidence .*\breadback\b/u },
    { fault: { kind: "root-evidence-unlocated" }, given: /^whyChain\.rootEvidence /u },
    { fault: { kind: "readback-missing" }, given: /^whyChain\.readback .*\brootEvidence\b/u },
    { fault: { kind: "owner-missing" }, given: /^whyChain\.owner /u },
    { fault: { kind: "symptom-unnamed" }, given: /^whyChain\.whys\.0\.why /u },
    { fault: { kind: "answer-restated", position: 3 }, given: /^whyChain\.whys\.3\.because /u },
    {
      fault: { kind: "cause-not-asked-about", position: 3, cause: ["parse", "unknown"] },
      given: /^whyChain\.whys\.3\.why .*\(parse, unknown\)$/u,
    },
    {
      fault: { kind: "root-cause-unlinked", cause: ["parse", "unknown"] },
      given: /^whyChain\.rootCause .*\(parse, unknown\)$/u,
    },
    { fault: { kind: "readback-without-therefore" }, given: /^whyChain\.readback .*"therefore"$/u },
    {
      fault: { kind: "readback-root-unnamed", root: ["parse", "unknown"] },
      given: /^whyChain\.readback .*\(parse, unknown\)$/u,
    },
    {
      fault: { kind: "readback-symptom-unnamed", symptom: ["event", "cast"] },
      given: /^whyChain\.readback .*\(event, cast\)$/u,
    },
  ])("gives $fault.kind at its place with its data", ({ fault, given }) => {
    const text = mapFaultsToText({ faults: [fault], rootEvidence: "rootEvidence" });

    expect(text).toMatch(given);
  });

  it("names the root's evidence rootCheck where version 1 records are read", () => {
    const text = mapFaultsToText({
      faults: [
        { kind: "root-evidence-missing" },
        { kind: "root-evidence-unlocated" },
        { kind: "readback-missing" },
      ],
      rootEvidence: "rootCheck",
    });

    expect(text).toMatch(
      /^whyChain\.rootCheck [^;]*; whyChain\.rootCheck [^;]*; whyChain\.readback [^;]*\brootCheck\b[^;]*$/u,
    );
  });

  it("keeps faults on one line when a field's own name holds a line break", () => {
    const text = mapFaultsToText({
      faults: [{ kind: "field-refused", path: ["a\nb"], refusal: { kind: "key-not-allowed" } }],
      rootEvidence: "rootEvidence",
    });

    expect(text).not.toContain("\n");
  });
});
