import type { Edition } from "../rule-set/edition-types.ts";

type Specifics = readonly [
  "outside-party",
  "target-type",
  "flagged-name",
  "pattern",
  "referenced-from",
];

export type Specific = Specifics[number];

export const SPECIFICS: Specifics = [
  "outside-party",
  "target-type",
  "flagged-name",
  "pattern",
  "referenced-from",
];

export type ReportedSpecifics = { readonly [Reported in Specific]?: string };

export type SpecificEditions = { readonly [Reported in Specific]?: Edition };

export type ReportedSpecific = { readonly specific: Specific; readonly reported: string };

export const mapSpecificsToReported = (request: {
  readonly specifics: ReportedSpecifics;
}): readonly ReportedSpecific[] =>
  SPECIFICS.flatMap((specific) => {
    const reported = request.specifics[specific];
    return reported === undefined ? [] : [{ specific, reported }];
  });
