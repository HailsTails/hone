import { assert, describe, expect, it } from "vitest";

import { createDisciplineId } from "../../../domain/rule-set/upgrade/create-discipline-id.ts";
import {
  createPieceFolderSegments,
  createVersionOneEnginesFolderSegments,
} from "./version-one-piece-folder.ts";

describe("createVersionOneEnginesFolderSegments", () => {
  it("is the install's engines source folder for the install's own rule set", () => {
    const place = { ruleSetRoot: "/install", installRoot: "/install" };

    const segments = createVersionOneEnginesFolderSegments(place);

    expect(segments).toEqual(["src", "infrastructure", "engines"]);
  });

  it("is the version 1 mechanisms folder for a rule set outside the install", () => {
    const place = { ruleSetRoot: "/team", installRoot: "/install" };

    const segments = createVersionOneEnginesFolderSegments(place);

    expect(segments).toEqual(["mechanisms"]);
  });
});

describe("createPieceFolderSegments", () => {
  it("names the piece folder of a discipline under a mechanism in the install's own rule set", () => {
    const cd14 = createDisciplineId("CD-14");
    assert(cd14.outcome === "ok");
    const piece = {
      ruleSetRoot: "/install",
      installRoot: "/install",
      mechanism: "walker" as const,
      discipline: cd14.value,
    };

    const segments = createPieceFolderSegments(piece);

    expect(segments).toEqual(["/install", "src", "infrastructure", "engines", "walker", "CD-14"]);
  });

  it("names the piece folder of a discipline under a mechanism in another rule set", () => {
    const tm1 = createDisciplineId("TM-1");
    assert(tm1.outcome === "ok");
    const piece = {
      ruleSetRoot: "/team",
      installRoot: "/install",
      mechanism: "eslint" as const,
      discipline: tm1.value,
    };

    const segments = createPieceFolderSegments(piece);

    expect(segments).toEqual(["/team", "mechanisms", "eslint", "TM-1"]);
  });
});
