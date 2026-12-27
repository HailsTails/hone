import { mapTextToPattern } from "./pattern-text.ts";

const GLOB_TOKEN = /\*\*\/|\*\*|\*|\?|[^*?]+/g;

type MapText = (text: string) => string;

const mapTokenToPattern = (token: string, mapText: MapText): string => {
  if (token === "**/") return "(?:[^/]+/)*";
  if (token === "**") return ".*";
  if (token === "*") return "[^/]*";
  if (token === "?") return "[^/]";
  return mapTextToPattern(mapText(token));
};

const mapGlobToPattern = (request: { readonly glob: string; readonly mapText: MapText }): string =>
  (request.glob.match(GLOB_TOKEN) ?? [])
    .map((token) => mapTokenToPattern(token, request.mapText))
    .join("");

export const GLOB_WILDCARD = /[*?]/;

export const createGlobExpression = (glob: string): RegExp => {
  const pattern = mapGlobToPattern({ glob, mapText: (text) => text });
  return new RegExp(GLOB_WILDCARD.test(glob) ? `^${pattern}$` : `^${pattern}(?:/.*)?$`);
};

export const createFilledFileExpression = (request: {
  readonly glob: string;
  readonly fillText: MapText;
}): RegExp =>
  new RegExp(`^${mapGlobToPattern({ glob: request.glob, mapText: request.fillText })}$`);
