import { createRequire } from "node:module";

import type { PackageManifestPort } from "../../../application/ports/host/package-manifest-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import { createNodeText } from "../node-text.ts";

const RESOLVING_FILE = "package.json";

export type ResolveModule = (request: {
  readonly from: string;
  readonly specifier: string;
}) => string;

export const createPackageManifestPort = (options: {
  readonly path: Pick<PathPort, "join">;
  readonly resolve: ResolveModule;
}): PackageManifestPort => ({
  read: (request) => {
    try {
      return {
        outcome: "ok",
        value: options.resolve({
          from: options.path.join({ segments: [request.folder, RESOLVING_FILE] }),
          specifier: `${request.packageName}/${RESOLVING_FILE}`,
        }),
      };
    } catch (thrown) {
      return {
        outcome: "failed",
        error: {
          kind: "package-manifest-unresolved",
          detail: createNodeText({ thrown }),
        },
      };
    }
  },
});

export const createDefaultPackageManifestPort = (options: {
  readonly path: Pick<PathPort, "join">;
}): PackageManifestPort =>
  createPackageManifestPort({
    path: options.path,
    resolve: (request) => createRequire(request.from).resolve(request.specifier),
  });
