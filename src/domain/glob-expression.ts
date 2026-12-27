import { mapTextToPattern } from "./pattern-text.ts";

const GLOB_TOKEN = /\*\*\/|\*\*|\*|\?|[^*?]+/g;

const mapTokenToPattern = (token: string): string => {
  if (token === "**/") return "(?:[^/]+/)*";
  if (token === "**") return ".*";
  if (token === "*") return "[^/]*";
  if (token === "?") return "[^/]";
  return mapTextToPattern(token);
};

export const GLOB_WILDCARD = /[*?]/;

export const createGlobExpression = (glob: string): RegExp => {
  const pattern = (glob.match(GLOB_TOKEN) ?? []).map(mapTokenToPattern).join("");
  return new RegExp(GLOB_WILDCARD.test(glob) ? `^${pattern}$` : `^${pattern}(?:/.*)?$`);
};
