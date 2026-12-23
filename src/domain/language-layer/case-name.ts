const TITLE_PARENTHETICAL = /\s*\([^)]*\)/g;

const NOT_A_NAME_CHARACTER = /[^a-z0-9]+/g;

const EDGE_HYPHEN = /^-|-$/g;

export const mapTitleToCaseName = (request: { readonly title: string }): string =>
  request.title
    .replace(TITLE_PARENTHETICAL, "")
    .toLowerCase()
    .replace(NOT_A_NAME_CHARACTER, "-")
    .replace(EDGE_HYPHEN, "");

export type CaseNameFault = {
  readonly kind: "case-misnamed";
  readonly name: string;
  readonly title: string;
  readonly titled: string;
};

export const findCaseNameFaults = (request: {
  readonly name: string;
  readonly title: string;
}): readonly CaseNameFault[] => {
  const { name, title } = request;
  const titled = mapTitleToCaseName({ title });
  return name === titled ? [] : [{ kind: "case-misnamed", name, title, titled }];
};
