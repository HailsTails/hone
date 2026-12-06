import type { Result } from "../result.ts";
import type { StaticEdition } from "./edition-of.ts";
import { isEdition } from "./edition-reach.ts";
import type { Edition } from "./edition-types.ts";

export type EditionRefused = { readonly kind: "not-an-edition" };

export const createEdition = <Text extends string>(
  text: StaticEdition<Text>,
): Result<Edition, EditionRefused> =>
  isEdition(text)
    ? { outcome: "ok", value: text }
    : { outcome: "failed", error: { kind: "not-an-edition" } };
