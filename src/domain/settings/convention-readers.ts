import type { Result } from "../result.ts";
import type { CheckChoiceRefusal } from "./check-choices.ts";
import {
  type ConventionKey,
  CONVENTIONS_REFUSED_WHEN_EMPTY,
  type ConventionsReading,
} from "./conventions.ts";
import type { SettingsNote } from "./settings-note.ts";

export type ConventionReader = {
  readonly address: string;
  readonly conventions: readonly ConventionKey[];
};

export const mapConventionReadersToSettingsOutcome = (request: {
  readonly reading: ConventionsReading;
  readonly readers: readonly ConventionReader[];
}): Result<readonly SettingsNote[], CheckChoiceRefusal> => {
  const empty = request.readers.flatMap(({ address, conventions }) =>
    CONVENTIONS_REFUSED_WHEN_EMPTY.filter((key) => conventions.includes(key))
      .filter((key) => request.reading.conventions[key].length === 0)
      .map((key) => ({ address, key })),
  );
  const [first] = empty;
  if (first !== undefined) {
    return { outcome: "failed", error: { kind: "convention-undeclared", ...first } };
  }
  const read = request.readers.flatMap(({ conventions }) => conventions);
  return {
    outcome: "ok",
    value: request.reading.declared
      .filter((key) => !read.includes(key))
      .flatMap((key): readonly SettingsNote[] =>
        key === "testFiles" || key === "fixtures" ? [] : [{ kind: "declared-not-read", key }],
      ),
  };
};
