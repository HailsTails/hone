import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { readProjectionState } from "./projection-states.ts";

const SLICE = "packages/a/disciplines.eslint.mjs";

describe("readProjectionState", () => {
  it("gives the state read for the file", () => {
    const slice = createRepoPath(SLICE);
    assert(slice.outcome === "ok");

    const state = readProjectionState({
      states: new Map([[slice.value, { presence: "present", text: "export default [];\n" }]]),
      file: slice.value,
    });

    expect(state).toEqual({
      outcome: "ok",
      value: { presence: "present", text: "export default [];\n" },
    });
  });

  it("fails as tool-failed, naming the file, when its state was not read", () => {
    const slice = createRepoPath(SLICE);
    assert(slice.outcome === "ok");

    const state = readProjectionState({ states: new Map(), file: slice.value });

    expect(state).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "unconverted",
          text: "the projection at packages/a/disciplines.eslint.mjs was not read",
        },
      },
    });
  });
});
