import { describe, expect, it } from "vitest";

import { scriptCommandsOf } from "./package-script-scanner.ts";

describe("scriptCommandsOf", () => {
  it("splits a command into tokens on runs of whitespace", () => {
    const script = "eslint  src\t--max-warnings 0";

    const read = scriptCommandsOf({ script });

    expect(read).toEqual({ outcome: "ok", value: [["eslint", "src", "--max-warnings", "0"]] });
  });

  it("keeps single- and double-quoted spans whole and removes their quotes", () => {
    const script = `eslint --rule 'hone/no-class-authoring: off' --ignore-pattern "dist/**"`;

    const read = scriptCommandsOf({ script });

    expect(read).toEqual({
      outcome: "ok",
      value: [["eslint", "--rule", "hone/no-class-authoring: off", "--ignore-pattern", "dist/**"]],
    });
  });

  it("splits commands at &&, ||, ; and | standing alone", () => {
    const script = "tsc && eslint . || echo failed ; echo done | cat";

    const read = scriptCommandsOf({ script });

    expect(read).toEqual({
      outcome: "ok",
      value: [["tsc"], ["eslint", "."], ["echo", "failed"], ["echo", "done"], ["cat"]],
    });
  });

  it("does not split at an operator inside quotes", () => {
    const script = `echo "a && b; c | d" 'e || f'`;

    const read = scriptCommandsOf({ script });

    expect(read).toEqual({ outcome: "ok", value: [["echo", "a && b; c | d", "e || f"]] });
  });

  it("splits commands at the parentheses of a subshell, keeping them out of the words", () => {
    const script = "(cd src && eslint --ignore-pattern 'legacy/**' .) && (tsc)";

    const read = scriptCommandsOf({ script });

    expect(read).toEqual({
      outcome: "ok",
      value: [["cd", "src"], ["eslint", "--ignore-pattern", "legacy/**", "."], ["tsc"]],
    });
  });

  it("keeps a parenthesis inside quotes or escaped as part of its word", () => {
    const script = String.raw`node -e "run()" ')' \(`;

    const read = scriptCommandsOf({ script });

    expect(read).toEqual({ outcome: "ok", value: [["node", "-e", "run()", ")", "("]] });
  });

  it.each(["diff <(ls a) b", "tee >(cat) < input"])(
    "refuses process substitution in %s as shell syntax",
    (script) => {
      const read = scriptCommandsOf({ script });

      expect(read).toEqual({ outcome: "failed", error: { kind: "shell-syntax" } });
    },
  );
});
