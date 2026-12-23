export type ImportForm =
  | "import-from"
  | "export-from"
  | "side-effect-import"
  | "import-equals"
  | "import-type"
  | "import-call"
  | "require-call"
  | "module-mock";

export type ImportSpecifierSite =
  | {
      readonly site: "literal";
      readonly text: string;
      readonly start: number;
      readonly end: number;
      readonly line: number;
    }
  | { readonly site: "computed"; readonly line: number };

export type WrittenImport = {
  readonly form: ImportForm;
  readonly position: number;
  readonly specifier: ImportSpecifierSite;
};
