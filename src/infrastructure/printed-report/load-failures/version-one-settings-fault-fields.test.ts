import { assert, describe, expect, it } from "vitest";

import { DOC_PAGES } from "../../../domain/report/doc-page.ts";
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import { createClauseAddress } from "../../../domain/rule-set/create-clause-address.ts";
import { NOT_ADOPTED, NOT_RUN } from "../../../domain/rule-set/identifiers.ts";
import { CHECK_SETTINGS_LISTINGS } from "../../../domain/settings/check-choices.ts";
import type { VersionOneSettingsFault } from "../../../domain/settings/selection/version-one-settings-fault.ts";
import { mapFailureToText } from "./failure-fields-table.ts";
import { VERSION_ONE_SETTINGS_FAULT_FIELDS } from "./version-one-settings-fault-fields.ts";

describe("VERSION_ONE_SETTINGS_FAULT_FIELDS", () => {
  it.each<{ readonly fault: VersionOneSettingsFault; readonly carried: RegExp }>([
    {
      fault: {
        kind: "field-refused",
        path: ["exclude", 3],
        refusal: { kind: "text-too-short", minimum: 7 },
      },
      carried: /^exclude\.3 .*\b7\b/u,
    },
    {
      fault: { kind: "field-refused", path: [], refusal: { kind: "missing" } },
      carried: /^the settings\b/u,
    },
    {
      fault: { kind: "assessment-unknown", concern: "lint", taken: ["forfeiture", "coverage"] },
      carried: /^assessment\.lint\b.*\bforfeiture, coverage$/u,
    },
  ])("gives $fault.kind with the data it carries", ({ fault, carried }) => {
    const text = mapFailureToText({
      table: VERSION_ONE_SETTINGS_FAULT_FIELDS,
      wording: { failure: fault, whole: "the settings" },
    });

    expect(text).toMatch(carried);
  });

  it.each([NOT_RUN, NOT_ADOPTED, DOC_PAGES.waivedClauses])(
    "names %s for the removed waived clauses",
    (named) => {
      const text = mapFailureToText({
        table: VERSION_ONE_SETTINGS_FAULT_FIELDS,
        wording: { failure: { kind: "waived-clauses-removed" }, whole: "the settings" },
      });

      expect(text).toContain(named);
    },
  );
});

describe("VERSION_ONE_SETTINGS_FAULT_FIELDS, a clause's settings", () => {
  it.each<{
    readonly name: string;
    readonly createFault: (place: { readonly clause: ClauseAddress }) => VersionOneSettingsFault;
    readonly carried: RegExp;
  }>([
    {
      name: "given twice, with both spellings",
      createFault: (place) => ({ kind: "clause-settings-given-twice", ...place }),
      carried: /^clauseSettings for CD-6#naming:.*\bhone\/CD-6#naming$/u,
    },
    {
      name: "whose piece takes none",
      createFault: (place) => ({ kind: "clause-takes-no-settings", ...place }),
      carried: /^clauseSettings for CD-6#naming: /u,
    },
    {
      name: "with a setting its piece doesn't take, with those it does",
      createFault: (place) => ({
        kind: "setting-not-taken",
        ...place,
        setting: "module",
        taken: ["allowedNames", "style"],
      }),
      carried: /^clauseSettings for CD-6#naming: .*\bmodule\b.*\ballowedNames, style$/u,
    },
    {
      name: "with a setting of another kind, with the kind it takes",
      createFault: (place) => ({
        kind: "setting-of-another-kind",
        ...place,
        setting: "allowedNames",
        expected: "array",
      }),
      carried: /^clauseSettings for CD-6#naming: .*\ballowedNames\b.*\ban array\b/u,
    },
    {
      name: "with a setting outside its choices, telling a number from text",
      createFault: (place) => ({
        kind: "setting-not-a-choice",
        ...place,
        setting: "style",
        choices: ["plain", 4],
      }),
      carried: /^clauseSettings for CD-6#naming: .*\bstyle\b.*"plain", 4$/u,
    },
  ])("names a clause $name", ({ createFault, carried }) => {
    const naming = createClauseAddress("CD-6#naming");
    assert(naming.outcome === "ok");
    const fault = createFault({ clause: naming.value });

    const text = mapFailureToText({
      table: VERSION_ONE_SETTINGS_FAULT_FIELDS,
      wording: { failure: fault, whole: "the settings" },
    });

    expect(text).toMatch(carried);
  });

  it.each(CHECK_SETTINGS_LISTINGS)("names a clause listed as %s", (listing) => {
    const naming = createClauseAddress("CD-6#naming");
    assert(naming.outcome === "ok");

    const text = mapFailureToText({
      table: VERSION_ONE_SETTINGS_FAULT_FIELDS,
      wording: {
        failure: { kind: "settings-of-unrun-clause", clause: naming.value, listing },
        whole: "the settings",
      },
    });

    expect(text).toMatch(/^clauseSettings for CD-6#naming: ./u);
  });
});
