import {
  mapSpecificsToReported,
  type ReportedSpecifics,
  type Specific,
} from "../../../../domain/language-layer/specifics.ts";
import { mapSpanTextToDeclaredName } from "./declared-name.ts";

const SPAN_SPECIFICS: {
  readonly [Reported in Specific]: (request: { readonly name: string }) => ReportedSpecifics;
} = {
  "outside-party": () => ({}),
  "target-type": () => ({}),
  pattern: () => ({}),
  "flagged-name": ({ name }) => ({ "flagged-name": name }),
  "referenced-from": () => ({}),
};

export const createSpanSpecifics = (request: {
  readonly reported: readonly Specific[];
  readonly spanText: string;
}): { readonly specifics?: ReportedSpecifics } => {
  const declared = mapSpanTextToDeclaredName(request.spanText);
  if (declared.kind === "unread") return {};
  const specifics = request.reported.reduce<ReportedSpecifics>(
    (read, specific) => ({ ...read, ...SPAN_SPECIFICS[specific]({ name: declared.name }) }),
    {},
  );
  return mapSpecificsToReported({ specifics }).length === 0 ? {} : { specifics };
};
