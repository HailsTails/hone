type HeadingInitial =
  | "A"
  | "B"
  | "C"
  | "D"
  | "E"
  | "F"
  | "G"
  | "H"
  | "I"
  | "J"
  | "K"
  | "L"
  | "M"
  | "N"
  | "O"
  | "P"
  | "Q"
  | "R"
  | "S"
  | "T"
  | "U"
  | "V"
  | "W"
  | "X"
  | "Y"
  | "Z";

type ShippedPage = "ADOPTING.md" | "MIGRATING.md";

export type DocSection = {
  readonly page: ShippedPage;
  readonly heading: `${HeadingInitial}${string}`;
};

export const DOC_SECTIONS = {
  typeScriptSeven: { page: "ADOPTING.md", heading: "On TypeScript 7" },
  eslintChecks: { page: "ADOPTING.md", heading: "Set up ESLint for `eslint` checks" },
  versionThree: { page: "MIGRATING.md", heading: "Moving from version 2 to version 3" },
  waivedClauses: { page: "MIGRATING.md", heading: "Moving off `waivedClauses`" },
} as const satisfies Readonly<Record<string, DocSection>>;

export const mapDocSectionToText = (request: { readonly section: DocSection }): string =>
  `the "${request.section.heading}" section of ${request.section.page}`;
