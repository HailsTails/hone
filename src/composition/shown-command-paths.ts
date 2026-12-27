import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../application/ports/host/path-port.ts";
import {
  packageLinkOf,
  UNLINKED,
} from "../infrastructure/command-line/installation/package-link.ts";
import type { ShownRequest } from "../infrastructure/command-line/installation/shown-path.ts";
import { mapEntryToInstallRoot } from "../infrastructure/node/modules/install-root.ts";

export const createShownRequest = (request: {
  readonly path: PathPort;
  readonly fileText: FileTextPort;
  readonly repo: string;
  readonly moduleUrl: string;
}): ShownRequest => {
  const { path, fileText } = request;
  const repoRoot = path.resolve({ path: request.repo });
  if (repoRoot.outcome === "failed") return { path, repoRoot: undefined, link: UNLINKED };
  const installRoot = mapEntryToInstallRoot({
    path,
    moduleUrl: request.moduleUrl,
    entry: "command",
  });
  return {
    path,
    repoRoot: repoRoot.value,
    link:
      installRoot.outcome === "failed"
        ? UNLINKED
        : packageLinkOf({
            path,
            fileText,
            repoRoot: repoRoot.value,
            installRoot: installRoot.value,
          }),
  };
};

export const createUnplacedShownRequest = (request: { readonly path: PathPort }): ShownRequest => ({
  path: request.path,
  repoRoot: undefined,
  link: UNLINKED,
});
