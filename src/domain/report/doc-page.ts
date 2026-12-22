import { TOOL_IDENTITY } from "../rule-set/tool-identity.ts";

export const DOC_PAGES = {
  typeScriptSeven: "docs/typescript-7.md",
  eslintChecks: "docs/eslint-checks.md",
  versionThree: "docs/version-2-to-3.md",
  waivedClauses: "docs/waived-clauses.md",
} as const;

export type DocPage = (typeof DOC_PAGES)[keyof typeof DOC_PAGES];

export const mapDocPageToText = (request: { readonly page: DocPage }): string =>
  `${request.page} in the ${TOOL_IDENTITY.packageName} package`;
