export type ImportBinding = "type-only" | "named-types" | "value";

export type ImportForm =
  | {
      readonly form: "import-from" | "export-from";
      readonly binding: ImportBinding;
    }
  | {
      readonly form: "import-equals";
      readonly binding: Exclude<ImportBinding, "named-types">;
    }
  | {
      readonly form:
        | "side-effect-import"
        | "import-type"
        | "import-call"
        | "require-call"
        | "module-mock";
    };

export type ImportSpecifierSite =
  | {
      readonly site: "literal";
      readonly text: string;
      readonly start: number;
      readonly end: number;
      readonly line: number;
    }
  | { readonly site: "computed"; readonly text: string; readonly line: number };

export type WrittenImport = ImportForm & {
  readonly position: number;
  readonly specifier: ImportSpecifierSite;
};
