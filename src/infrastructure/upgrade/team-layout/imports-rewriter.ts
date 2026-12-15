import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { LoadImportSpecifierSites } from "../../../application/ports/syntax/import-specifier-sites.ts";
import type { ImportsRewriterOf } from "../../../application/ports/upgrade/version-one-team-layout.ts";
import { createMovedImportsRewrite } from "./moved-imports.ts";

export const createImportsRewriterOf =
  (options: {
    readonly loadSites: LoadImportSpecifierSites;
    readonly path: PathPort;
  }): ImportsRewriterOf =>
  async () => {
    const readSites = await options.loadSites();
    return readSites.outcome === "failed"
      ? readSites
      : {
          outcome: "ok",
          value: createMovedImportsRewrite({ path: options.path, readSites: readSites.value }),
        };
  };
