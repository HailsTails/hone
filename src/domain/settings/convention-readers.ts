import type { CheckAddressText } from "../language-layer/check-address-text.ts";
import { exclusionOf } from "../repository/exclusion.ts";
import type { RepoPath } from "../repository/repo-path-types.ts";
import type { Result } from "../result.ts";
import { mapCheckToCasingReach, mapFolderCasingToReaches } from "./casing.ts";
import type { CheckChoiceRefusal } from "./check-choices.ts";
import {
  type ConventionKey,
  type ConventionRefusedWhenEmpty,
  type Conventions,
  CONVENTIONS_REFUSED_WHEN_EMPTY,
  type ConventionsReading,
} from "./conventions.ts";
import type { SettingsNote } from "./settings-note.ts";

export type ConventionReader = {
  readonly address: CheckAddressText;
  readonly conventions: readonly ConventionKey[];
};

const mapUnreadCasingToNotes = (request: {
  readonly reading: ConventionsReading;
  readonly readers: readonly ConventionReader[];
}): readonly SettingsNote[] => {
  const readers = request.readers.filter(({ conventions }) => conventions.includes("casing"));
  const read = readers.map(({ address }) => mapCheckToCasingReach(address));
  const chosen = new Set(request.reading.conventions.casing.flatMap(mapFolderCasingToReaches));
  return readers.length === 0
    ? []
    : [...chosen]
        .filter((reach) => !read.includes(reach))
        .map((reach): SettingsNote => ({ kind: "casing-not-read", reach }));
};

const mapConventionToContents = (request: {
  readonly key: ConventionRefusedWhenEmpty;
  readonly conventions: Pick<Conventions, ConventionRefusedWhenEmpty>;
}): "empty" | "held" => {
  const { key, conventions } = request;
  const held = {
    layers: conventions.layers,
    fixtures: conventions.fixtures.flatMap(({ names }) => names),
    vendored: conventions.vendored,
  } satisfies Record<ConventionRefusedWhenEmpty, readonly unknown[]>;
  return held[key].length === 0 ? "empty" : "held";
};

const findExcludedVendoredFolder = (request: {
  readonly vendored: Conventions["vendored"];
  readonly excluded: readonly RepoPath[];
  readonly readers: readonly ConventionReader[];
}): CheckChoiceRefusal | undefined => {
  const reader = request.readers.find(({ conventions }) => conventions.includes("vendored"));
  if (reader === undefined) return undefined;
  const [first] = request.vendored.flatMap(({ folder }) =>
    request.excluded
      .filter((entry) => exclusionOf({ path: folder, excluded: [entry] }) === "excluded")
      .map((exclude) => ({ folder, exclude })),
  );
  return first === undefined
    ? undefined
    : { kind: "vendored-folder-excluded", address: reader.address, ...first };
};

export const mapConventionReadersToSettingsOutcome = (request: {
  readonly excluded: readonly RepoPath[];
  readonly reading: ConventionsReading;
  readonly readers: readonly ConventionReader[];
}): Result<readonly SettingsNote[], CheckChoiceRefusal> => {
  const empty = request.readers.flatMap(({ address, conventions }) =>
    CONVENTIONS_REFUSED_WHEN_EMPTY.filter((key) => conventions.includes(key))
      .filter(
        (key) =>
          mapConventionToContents({ key, conventions: request.reading.conventions }) === "empty",
      )
      .map((key) => ({ address, key })),
  );
  const [first] = empty;
  if (first !== undefined) {
    return { outcome: "failed", error: { kind: "convention-undeclared", ...first } };
  }
  const excludedFolder = findExcludedVendoredFolder({
    ...request,
    vendored: request.reading.conventions.vendored,
  });
  if (excludedFolder !== undefined) {
    return { outcome: "failed", error: excludedFolder };
  }
  const read = request.readers.flatMap(({ conventions }) => conventions);
  return {
    outcome: "ok",
    value: [
      ...(request.reading.earlierForms ?? []).map((key): SettingsNote => ({
        kind: "earlier-form",
        key,
      })),
      ...request.reading.declared
        .filter((key) => !read.includes(key))
        .flatMap((key): readonly SettingsNote[] =>
          key === "testFiles" || key === "fixtures" || key === "vendored"
            ? []
            : [{ kind: "declared-not-read", key }],
        ),
      ...mapUnreadCasingToNotes(request),
    ],
  };
};
