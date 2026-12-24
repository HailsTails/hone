export const REPORT_FILTERS = ["asymmetric-matchers"] as const;

export type ReportFilter = (typeof REPORT_FILTERS)[number];

const BOUND_NAME = String.raw`(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\[[^\]]*\]|[\w$]+)`;

const ASYMMETRIC_MATCHER = new RegExp(
  String.raw`^(?:${BOUND_NAME}\s*(?::[^=(]*=|[:=])\s*)?expect\s*\.\s*(?:not\s*\.\s*)?[\w$]+\s*\(`,
  "u",
);

export const listKeptReports = <Report extends { readonly spanText: string }>(request: {
  readonly leavesOut: ReportFilter | undefined;
  readonly reports: readonly Report[];
}): readonly Report[] => {
  switch (request.leavesOut) {
    case undefined:
      return request.reports;
    case "asymmetric-matchers":
      return request.reports.filter(({ spanText }) => !ASYMMETRIC_MATCHER.test(spanText));
  }
};
