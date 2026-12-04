type Specifics = readonly ["outside-party", "target-type"];

export type Specific = Specifics[number];

export const SPECIFICS: Specifics = ["outside-party", "target-type"];

export type ReportedSpecifics = { readonly [Reported in Specific]?: string };

export type ReportedSpecific = { readonly specific: Specific; readonly reported: string };

export const mapSpecificsToReported = (request: {
  readonly specifics: ReportedSpecifics;
}): readonly ReportedSpecific[] =>
  SPECIFICS.flatMap((specific) => {
    const reported = request.specifics[specific];
    return reported === undefined ? [] : [{ specific, reported }];
  });
