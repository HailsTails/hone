import { assert, describe, expect, it } from "vitest";

import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { mapTextToCheckSettingKind, readCheckSetting } from "./check-setting.ts";

const BINDING = {
  address: "machine-touched-in-a-unit-test#machine-module-or-global",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/walker/machine-module-or-global",
  settings: { module: "machine-reach.ts" },
  settingValues: {
    machinePackages: { kind: "text-list", value: ["pg"] },
    markers: { kind: "value", value: ["TODO"] },
  },
} satisfies Omit<CheckBinding, "edition">;

describe("readCheckSetting", () => {
  it("reads the typed value of a setting of the kind asked for", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const binding = { ...BINDING, edition: edition.value };

    const read = readCheckSetting({ binding, name: "machinePackages", kind: "text-list" });

    expect(read).toEqual({ outcome: "ok", value: ["pg"] });
  });

  it.each([
    { name: "machinePackages", kind: "pattern-list" },
    { name: "toString", kind: "text-list" },
    { name: "packages", kind: "text-list" },
  ] as const)("refuses $name asked for as $kind, naming the check", ({ name, kind }) => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const binding = { ...BINDING, edition: edition.value };

    const read = readCheckSetting({ binding, name, kind });

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "setting-undeclared",
        pieceRoot: "/install/walker/machine-module-or-global",
        check: "machine-touched-in-a-unit-test#machine-module-or-global",
        settingKind: kind,
        setting: name,
      },
    });
  });

  it("names the kind to declare when a list is read from a setting declared without one", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const binding = { ...BINDING, edition: edition.value };

    const read = readCheckSetting({ binding, name: "markers", kind: "text-list" });

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "setting-kind-undeclared",
        pieceRoot: "/install/walker/machine-module-or-global",
        check: "machine-touched-in-a-unit-test#machine-module-or-global",
        settingKind: "text-list",
        setting: "markers",
      },
    });
  });

  it("gives the value of a setting declared without a kind when asked for a value", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const binding = { ...BINDING, edition: edition.value };

    const read = readCheckSetting({ binding, name: "markers", kind: "value" });

    expect(read).toEqual({ outcome: "ok", value: ["TODO"] });
  });

  it("refuses a kind outside the kinds, as a JavaScript piece may ask for one", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");
    const binding = { ...BINDING, edition: edition.value };

    const read: unknown = Reflect.apply(readCheckSetting, undefined, [
      { binding, name: "machinePackages", kind: "regex-list" },
    ]);

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "setting-kind-unknown",
        pieceRoot: "/install/walker/machine-module-or-global",
        check: "machine-touched-in-a-unit-test#machine-module-or-global",
        setting: "machinePackages",
      },
    });
  });
});

describe("mapTextToCheckSettingKind", () => {
  it("reads a kind from its own text", () => {
    const kind = mapTextToCheckSettingKind({ text: "pattern-list" });

    expect(kind).toBe("pattern-list");
  });

  it("reads no kind from text outside the kinds", () => {
    const kind = mapTextToCheckSettingKind({ text: "list" });

    expect(kind).toBeUndefined();
  });
});
