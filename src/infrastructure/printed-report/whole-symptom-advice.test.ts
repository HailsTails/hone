import { describe, expect, it } from "vitest";

import { CHECK_ADDRESS_FORM } from "../../domain/language-layer/check-address-text.ts";
import { mapWholeSymptomHeldToAdvice } from "./whole-symptom-advice.ts";

describe("mapWholeSymptomHeldToAdvice", () => {
  it.each(["on-a-touched-file", "added-or-changed"] as const)(
    "names the prune-debt command it is given and the form of a check address for debt %s",
    (held) => {
      const pruneCommand = "node /work/shop/hone.js prune-debt --repo /work/shop";

      const advice = mapWholeSymptomHeldToAdvice({ held, pruneCommand });

      expect(advice).toContain(pruneCommand);
      expect(advice).toContain(CHECK_ADDRESS_FORM);
    },
  );

  it("advises differently for debt on a touched file than for debt added or changed", () => {
    const pruneCommand = "hone prune-debt";

    const touched = mapWholeSymptomHeldToAdvice({ held: "on-a-touched-file", pruneCommand });
    const added = mapWholeSymptomHeldToAdvice({ held: "added-or-changed", pruneCommand });

    expect(touched).not.toEqual(added);
  });
});
