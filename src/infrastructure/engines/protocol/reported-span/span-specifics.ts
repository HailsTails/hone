import type { ReportedSpecifics, Specific } from "../../../../domain/language-layer/specifics.ts";
import { mapSpanTextToDeclaredName } from "./declared-name.ts";

type SpecificSource = "reported-span" | "piece";

const SPECIFIC_SOURCES: { readonly [Reported in Specific]: SpecificSource } = {
  "outside-party": "piece",
  "target-type": "piece",
  "flagged-name": "reported-span",
};

export const createSpanSpecifics = (request: {
  readonly reported: readonly Specific[];
  readonly spanText: string;
}): { readonly specifics?: ReportedSpecifics } => {
  const declared = mapSpanTextToDeclaredName(request.spanText);
  const read =
    declared.kind === "unread"
      ? []
      : request.reported
          .filter((specific) => SPECIFIC_SOURCES[specific] === "reported-span")
          .map((specific) => [specific, declared.name]);
  return read.length === 0 ? {} : { specifics: Object.fromEntries(read) };
};
