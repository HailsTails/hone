import type { GeneratedFiles } from "./conventions.ts";

const GLOB_TOKEN = /\*\*\/|\*\*|\*|\?|[^*?]+/g;

const REGEX_SPECIAL = /[.+^${}()|[\]\\]/g;

const mapTokenToPattern = (token: string): string => {
  if (token === "**/") return "(?:[^/]+/)*";
  if (token === "**") return ".*";
  if (token === "*") return "[^/]*";
  if (token === "?") return "[^/]";
  return token.replaceAll(REGEX_SPECIAL, "\\$&");
};

const WILDCARD = /[*?]/;

const mapGlobToExpression = (glob: string): RegExp => {
  const pattern = (glob.match(GLOB_TOKEN) ?? []).map(mapTokenToPattern).join("");
  return new RegExp(WILDCARD.test(glob) ? `^${pattern}$` : `^${pattern}(?:/.*)?$`);
};

export const mapFileToGeneratedFiles = (request: {
  readonly generated: readonly GeneratedFiles[];
  readonly file: string;
}): GeneratedFiles | undefined =>
  request.generated.find(({ files }) =>
    files.some((glob) => mapGlobToExpression(glob).test(request.file)),
  );
