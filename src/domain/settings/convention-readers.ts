import type { Result } from "../result.ts";
import type { CheckChoiceRefusal } from "./check-choices.ts";
import { type ConventionKey, CONVENTIONS_READ_ONLY_WHEN_DECLARED } from "./conventions.ts";
import type { SettingsNote } from "./settings-note.ts";

export type ConventionReader = {
  readonly address: string;
  readonly conventions: readonly ConventionKey[];
};

export const mapConventionReadersToSettingsOutcome = (request: {
  readonly declared: readonly ConventionKey[];
  readonly readers: readonly ConventionReader[];
}): Result<readonly SettingsNote[], CheckChoiceRefusal> => {
  const undeclared = request.readers.flatMap(({ address, conventions }) =>
    conventions
      .filter((key) => CONVENTIONS_READ_ONLY_WHEN_DECLARED.includes(key))
      .filter((key) => !request.declared.includes(key))
      .map((key) => ({ address, key })),
  );
  const [first] = undeclared;
  if (first !== undefined) {
    return { outcome: "failed", error: { kind: "convention-undeclared", ...first } };
  }
  const read = request.readers.flatMap(({ conventions }) => conventions);
  return {
    outcome: "ok",
    value: request.declared
      .filter((key) => !read.includes(key))
      .flatMap((key): readonly SettingsNote[] =>
        key === "testFiles" || key === "fixtures" ? [] : [{ kind: "declared-not-read", key }],
      ),
  };
};
