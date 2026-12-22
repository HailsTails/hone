import { CHECK_ADDRESS_FORM } from "../../domain/language-layer/check-address-text.ts";
import type { WholeSymptomHeld } from "../../domain/records/answering/debt-comparison.ts";
import type { PruneCommand } from "./records/debt-lines.ts";

export const mapWholeSymptomHeldToAdvice = (
  request: PruneCommand & { readonly held: WholeSymptomHeld },
): string => {
  switch (request.held) {
    case "on-a-touched-file":
      return `its debt answers the whole symptom and holds no count per check, so a change cannot touch the file; in a change that does not touch it, run ${request.pruneCommand} to replace it with counted ${CHECK_ADDRESS_FORM} debt`;
    case "added-or-changed":
      return `debt answering the whole symptom was added or changed and holds no count per check; run ${request.pruneCommand} to replace it with counted ${CHECK_ADDRESS_FORM} debt`;
  }
};
