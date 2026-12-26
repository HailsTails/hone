import type { ProjectedFile } from "./checks-run-report.ts";

export type ProjectionCurrency = "current" | "out-of-date";

const createCompactJson = (text: string): string | undefined => {
  try {
    return JSON.stringify(JSON.parse(text));
  } catch {
    return undefined;
  }
};

export const mapCommittedToCurrency = (request: {
  readonly projected: Pick<ProjectedFile, "file" | "text">;
  readonly committed: string;
}): ProjectionCurrency => {
  const { projected, committed } = request;
  const holdsProjection = projected.file.endsWith(".json")
    ? createCompactJson(committed) === createCompactJson(projected.text)
    : committed.replaceAll("\r\n", "\n") === projected.text;
  return holdsProjection ? "current" : "out-of-date";
};
