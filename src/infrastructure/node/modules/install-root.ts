import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { LoadFailure } from "../../../domain/report/load-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import { FOLDERS_BETWEEN_INSTALL_ROOT_AND_ENTRY, type InstallEntry } from "./install-layout.ts";

export type InstallRootUnresolvable = Extract<
  LoadFailure,
  { readonly kind: "install-root-unresolvable" }
>;

const createInstallRootUnresolvable = (request: {
  readonly url: string;
  readonly detail: string;
}): { readonly outcome: "failed"; readonly error: InstallRootUnresolvable } => ({
  outcome: "failed",
  error: { kind: "install-root-unresolvable", url: request.url, detail: request.detail },
});

export const mapEntryToInstallRoot = (request: {
  readonly path: PathPort;
  readonly moduleUrl: string;
  readonly entry: InstallEntry;
}): Result<AbsolutePath, InstallRootUnresolvable> => {
  const entryFile = request.path.fromFileUrl({ url: request.moduleUrl });
  if (entryFile.outcome === "failed") {
    return createInstallRootUnresolvable({
      url: entryFile.error.url,
      detail: entryFile.error.detail,
    });
  }
  const foldersAbove = FOLDERS_BETWEEN_INSTALL_ROOT_AND_ENTRY[request.entry];
  const resolved = request.path.resolve({
    path: Array.from({ length: foldersAbove }).reduce<string>(
      (path) => request.path.directoryOf({ path }),
      request.path.directoryOf({ path: entryFile.value }),
    ),
  });
  if (resolved.outcome === "failed") {
    return createInstallRootUnresolvable({
      url: request.moduleUrl,
      detail: `the install root, ${foldersAbove} folders above the entry file's own folder, is not an absolute path`,
    });
  }
  return resolved;
};
