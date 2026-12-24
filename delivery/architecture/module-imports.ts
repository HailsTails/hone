import type { WrittenImport } from "../../src/domain/runner/written-import-types.ts";

export const IMPORT_FORMS = ["value", "type-only", "dynamic"] as const;

export type ImportForm = (typeof IMPORT_FORMS)[number];

export type ModuleImport = {
  readonly specifier: string;
  readonly form: ImportForm;
};

const mapWrittenImportToForm = (written: WrittenImport): ImportForm => {
  switch (written.form) {
    case "import-from":
    case "export-from":
    case "import-equals":
      return written.binding === "type-only" ? "type-only" : "value";
    case "import-type":
      return "type-only";
    case "side-effect-import":
      return "value";
    case "import-call":
    case "require-call":
    case "module-mock":
      return "dynamic";
  }
};

export const mapWrittenImportToModuleImport = (written: WrittenImport): ModuleImport => ({
  specifier: written.specifier.text,
  form: mapWrittenImportToForm(written),
});
