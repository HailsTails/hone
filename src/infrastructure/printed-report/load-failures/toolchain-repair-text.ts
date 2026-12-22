import { DOC_PAGES, mapDocPageToText } from "../../../domain/report/doc-page.ts";
import { TOOL_IDENTITY } from "../../../domain/rule-set/tool-identity.ts";
import type { ToolchainRepair } from "./toolchain-repair.ts";

const SUPPORTED_VERSION_REPAIR =
  "add a supported version to the devDependencies of the repository root";

export const mapToolchainRepairToText = (request: { readonly repair: ToolchainRepair }): string => {
  const { repair } = request;
  switch (repair.repair) {
    case "run-typescript-6-beside-7":
      return `TypeScript 7 runs beside Hone with TypeScript 6 installed as typescript and TypeScript 7 as @typescript/native, as ${mapDocPageToText({ page: DOC_PAGES.typeScriptSeven })} shows`;
    case "complete-the-install":
      return `${repair.packageName} is a required peer of ${TOOL_IDENTITY.packageName}, so this install is incomplete; ${SUPPORTED_VERSION_REPAIR} and reinstall`;
    case "add-a-supported-version":
      return SUPPORTED_VERSION_REPAIR;
    case "add-a-supported-version-of-each":
      return "add a supported version of each to the devDependencies of the repository root";
    case "reinstall-the-dependencies":
      return "reinstall the repository's dependencies with its package manager, so the installed copy is whole";
  }
};
