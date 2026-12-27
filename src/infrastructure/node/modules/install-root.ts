import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { CommandLineFailure } from "../../../domain/command-line/command-line-failure.ts";
import type { InstallRootCause } from "../../../domain/report/install-root-cause.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import { FOLDERS_BETWEEN_INSTALL_ROOT_AND_ENTRY, type InstallEntry } from "./install-layout.ts";

export type InstallRootUnresolvable = Extract<
  CommandLineFailure,
  { readonly kind: "install-root-unresolvable" }
>;

const createInstallRootUnresolvable = (request: {
  readonly url: string;
  readonly cause: InstallRootCause;
}): { readonly outcome: "failed"; readonly error: InstallRootUnresolvable } => ({
  outcome: "failed",
  error: { kind: "install-root-unresolvable", url: request.url, cause: request.cause },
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
      cause: { kind: "entry-unresolved", detail: entryFile.error.detail },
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
      cause: { kind: "root-not-absolute", foldersAbove },
    });
  }
  return resolved;
};
