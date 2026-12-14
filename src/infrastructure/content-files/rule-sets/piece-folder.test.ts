import { assert, describe, expect, it } from "vitest";

import { createCatalogueName } from "../../../domain/language-layer/catalogue-name.ts";
import { disciplineIdOf } from "../../../domain/rule-set/discipline-id-of.ts";
import {
  createEnginesFolderSegments,
  createNamedPieceFolderSegments,
  createPieceFolderSegments,
  createVersionOneEnginesFolderSegments,
} from "./piece-folder.ts";

describe("createEnginesFolderSegments", () => {
  it("is the install's engines source folder for the install's own rule set", () => {
    const place = { ruleSetRoot: "/install", installRoot: "/install" };

    const segments = createEnginesFolderSegments(place);

    expect(segments).toEqual(["src", "infrastructure", "engines"]);
  });

  it("is the engines folder for a rule set outside the install", () => {
    const place = { ruleSetRoot: "/team", installRoot: "/install" };

    const segments = createEnginesFolderSegments(place);

    expect(segments).toEqual(["engines"]);
  });
});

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
    const piece = {
      ruleSetRoot: "/install",
      installRoot: "/install",
      mechanism: "walker" as const,
      discipline: disciplineIdOf("CD-14"),
    };

    const segments = createPieceFolderSegments(piece);

    expect(segments).toEqual(["/install", "src", "infrastructure", "engines", "walker", "CD-14"]);
  });

  it("names the piece folder of a discipline under a mechanism in another rule set", () => {
    const piece = {
      ruleSetRoot: "/team",
      installRoot: "/install",
      mechanism: "eslint" as const,
      discipline: disciplineIdOf("TM-1"),
    };

    const segments = createPieceFolderSegments(piece);

    expect(segments).toEqual(["/team", "mechanisms", "eslint", "TM-1"]);
  });
});

describe("createNamedPieceFolderSegments", () => {
  it("locates a shipped check by its symptom and name", () => {
    const ambientRandomness = createCatalogueName("ambient-randomness");
    assert(ambientRandomness.outcome === "ok");
    const directCall = createCatalogueName("direct-call");
    assert(directCall.outcome === "ok");
    const piece = {
      ruleSetRoot: "/install",
      installRoot: "/install",
      mechanism: "walker" as const,
      symptom: ambientRandomness.value,
      check: directCall.value,
    };

    const segments = createNamedPieceFolderSegments(piece);

    expect(segments).toEqual([
      "/install",
      "src",
      "infrastructure",
      "engines",
      "walker",
      "ambient-randomness",
      "direct-call",
    ]);
  });

  it("locates a team's check under its engines folder by its symptom and name", () => {
    const scratchFile = createCatalogueName("scratch-file");
    assert(scratchFile.outcome === "ok");
    const scratchFiles = createCatalogueName("scratch-files");
    assert(scratchFiles.outcome === "ok");
    const piece = {
      ruleSetRoot: "/team",
      installRoot: "/install",
      mechanism: "walker" as const,
      symptom: scratchFile.value,
      check: scratchFiles.value,
    };

    const segments = createNamedPieceFolderSegments(piece);

    expect(segments).toEqual(["/team", "engines", "walker", "scratch-file", "scratch-files"]);
  });
});
