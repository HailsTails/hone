import { describe, expect, it } from "vitest";

import { scriptCommandsOf } from "./package-script-scanner.ts";

describe("scriptCommandsOf", () => {
  it("splits a command into tokens on runs of whitespace", () => {
    expect(scriptCommandsOf({ script: "eslint  src\t--max-warnings 0" })).toEqual({
      outcome: "ok",
      value: [["eslint", "src", "--max-warnings", "0"]],
    });
  });

  it("keeps single- and double-quoted spans whole and removes their quotes", () => {
    expect(
      scriptCommandsOf({
        script: `eslint --rule 'hone/no-class-authoring: off' --ignore-pattern "dist/**"`,
      }),
    ).toEqual({
      outcome: "ok",
      value: [["eslint", "--rule", "hone/no-class-authoring: off", "--ignore-pattern", "dist/**"]],
    });
  });

  it("splits commands at &&, ||, ; and | standing alone", () => {
    expect(
      scriptCommandsOf({ script: "tsc && eslint . || echo failed ; echo done | cat" }),
    ).toEqual({
      outcome: "ok",
      value: [["tsc"], ["eslint", "."], ["echo", "failed"], ["echo", "done"], ["cat"]],
    });
  });

  it("does not split at an operator inside quotes", () => {
    expect(scriptCommandsOf({ script: `echo "a && b; c | d" 'e || f'` })).toEqual({
      outcome: "ok",
      value: [["echo", "a && b; c | d", "e || f"]],
    });
  });
});
