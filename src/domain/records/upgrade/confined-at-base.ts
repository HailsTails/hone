import type { ConsumerSelectionFile } from "../../settings/upgrade/selection/selection-file.ts";
import { type ConfinedPackages, mapSelectionToConfinedPackages } from "./selection-mapping.ts";

export type BaseSelection =
  | { readonly presence: "absent-from-base" }
  | { readonly presence: "present-in-base"; readonly selection: ConsumerSelectionFile }
  | { readonly presence: "unreadable-in-base" };

export type ConfinedAtBase =
  | Extract<ConfinedPackages, { readonly confined: "listed" }>
  | { readonly confined: "unreadable" };

const NO_SELECTION_CONFINES_NOTHING: ConfinedAtBase = { confined: "listed", packages: [] };

const UNREADABLE_AT_BASE: ConfinedAtBase = { confined: "unreadable" };

export const mapBaseSelectionToConfined = (request: {
  readonly selection: BaseSelection;
}): ConfinedAtBase => {
  const { selection } = request;
  switch (selection.presence) {
    case "absent-from-base":
      return NO_SELECTION_CONFINES_NOTHING;
    case "present-in-base": {
      const confined = mapSelectionToConfinedPackages({ selection: selection.selection });
      return confined.confined === "listed" ? confined : UNREADABLE_AT_BASE;
    }
    case "unreadable-in-base":
      return UNREADABLE_AT_BASE;
  }
};

export const mapConfinedToPackages = (request: {
  readonly confined: ConfinedAtBase;
}): readonly string[] => {
  const { confined } = request;
  switch (confined.confined) {
    case "listed":
      return confined.packages;
    case "unreadable":
      return [];
  }
};
