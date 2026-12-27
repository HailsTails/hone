import { onOneLine } from "../printed-text.ts";

export type LoadFailureDetails = readonly [string, ...string[]];

export const mapFieldsToDetail = (request: { readonly fields: readonly string[] }): string =>
  request.fields.map((text) => onOneLine({ text })).join(" ");

export const mapDetailsToLoadFailureLines = (request: {
  readonly details: LoadFailureDetails;
}): LoadFailureDetails => {
  const [first, ...rest] = request.details;
  return [`load failure: ${first}`, ...rest.map((detail) => `load failure: ${detail}`)];
};

export const mapDetailsToLoadFailureText = (request: {
  readonly details: LoadFailureDetails;
}): string =>
  mapDetailsToLoadFailureLines(request)
    .map((line) => `${line}\n`)
    .join("");
