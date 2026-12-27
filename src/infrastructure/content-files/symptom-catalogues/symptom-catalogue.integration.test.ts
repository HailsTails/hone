import { assert, describe, expect, it } from "vitest";

import { createDefaultDirectoryPort } from "../../node/file-system/file-system-port.ts";
import { createDefaultFileTextPort } from "../../node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../../node/path-port.ts";
import { readVersionOneAdditions } from "../../upgrade/version-one-clauses/version-one-additions.ts";
import { absolutePathSchema } from "../absolute-path.ts";
import { readBoundCatalogue } from "./bound-catalogue.ts";

describe("rules/typescript/symptoms.json, read from this repository through the catalogue's reader", () => {
  it("reads into the typed catalogue", () => {
    const path = createDefaultPathPort({});
    const repoRoot = absolutePathSchema.parse(
      path.join({ segments: [import.meta.dirname, "..", "..", "..", ".."] }),
    );

    const reading = readBoundCatalogue({
      readAdditions: readVersionOneAdditions,
      ruleSet: "hone",
      inheritedRecordKinds: [],
      directory: createDefaultDirectoryPort({}),
      fileText: createDefaultFileTextPort({}),
      path,
      ruleSetRoot: repoRoot,
      installRoot: repoRoot,
    });

    assert(reading.outcome === "ok");
    expect(reading.value.held).toBe("catalogue");
  });
});
