import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { createEdition } from "../../domain/rule-set/create-edition.ts";
import { createCaseUnderTest } from "./create-case-under-test.ts";

describe("createCaseUnderTest", () => {
  it("gives an example without an edition the default edition", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const fileName = createRepoPath("src/first.ts");
    assert(fileName.outcome === "ok");
    const request = {
      example: {
        name: "first edition",
        fileName: fileName.value,
        source: "const first = 1;",
        expectedLines: [],
      },
      defaultEdition: firstEdition.value,
    };

    const created = createCaseUnderTest(request);

    expect(created).toEqual({
      name: "first edition",
      file: "src/first.ts",
      source: "const first = 1;",
      edition: "1",
    });
  });

  it("preserves an explicit example edition", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const secondEdition = createEdition("2");
    assert(secondEdition.outcome === "ok");
    const fileName = createRepoPath("src/second.ts");
    assert(fileName.outcome === "ok");
    const request = {
      example: {
        name: "second edition",
        fileName: fileName.value,
        source: "const second = 2;",
        expectedLines: [1],
        edition: secondEdition.value,
      },
      defaultEdition: firstEdition.value,
    };

    const created = createCaseUnderTest(request);

    expect(created).toEqual({
      name: "second edition",
      file: "src/second.ts",
      source: "const second = 2;",
      edition: "2",
    });
  });
});
