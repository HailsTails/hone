import type { CheckAddressText } from "../language-layer/check-address-text.ts";
import type { CheckBinding } from "../runner/check-binding.ts";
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

export const GLOB_WILDCARD = /[*?]/;

const mapGlobToExpression = (glob: string): RegExp => {
  const pattern = (glob.match(GLOB_TOKEN) ?? []).map(mapTokenToPattern).join("");
  return new RegExp(GLOB_WILDCARD.test(glob) ? `^${pattern}$` : `^${pattern}(?:/.*)?$`);
};

export const mapFileToGeneratedFiles = (request: {
  readonly generated: readonly GeneratedFiles[];
  readonly file: string;
}): GeneratedFiles | undefined =>
  request.generated.find(({ files }) =>
    files.some((glob) => mapGlobToExpression(glob).test(request.file)),
  );

export const createGeneratedReaders = (request: {
  readonly checks: readonly Pick<CheckBinding, "address" | "conventions">[];
}): ReadonlySet<CheckAddressText> =>
  new Set(
    request.checks
      .filter(({ conventions }) => conventions?.includes("generated") === true)
      .map(({ address }) => address),
  );

export const mapPairToGeneratedScope = (request: {
  readonly readers: ReadonlySet<CheckAddressText>;
  readonly generated: readonly GeneratedFiles[];
  readonly check: CheckAddressText;
  readonly file: string;
}): "generated" | "authored" =>
  request.readers.has(request.check) &&
  mapFileToGeneratedFiles({ generated: request.generated, file: request.file }) !== undefined
    ? "generated"
    : "authored";
