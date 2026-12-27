import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";

import type { TemporaryDirectoryFailure } from "../../../application/ports/file-system/temporary-directory-failure.ts";
import { failureDetailOf } from "../../../domain/failure-detail.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { isAbsolutePath } from "../../../domain/repository/absolute-path.ts";
import type { Result } from "../../../domain/result.ts";
import { createNodeText } from "../node-text.ts";
import { createDefaultPathPort } from "../path-port.ts";
import { createDefaultDirectoryTreePort } from "./directory-tree-port.ts";

export type TemporaryDirectoryRefused = {
  readonly kind: "temporary-directory-failed";
  readonly failure: TemporaryDirectoryFailure;
};

const createDirectoryFailure = (
  failure: TemporaryDirectoryFailure,
): { readonly outcome: "failed"; readonly error: TemporaryDirectoryRefused } => ({
  outcome: "failed",
  error: { kind: "temporary-directory-failed", failure },
});

const path = createDefaultPathPort({});
const tree = createDefaultDirectoryTreePort();
const TEMPORARY_PREFIX = "hone-";

export const createFreshDirectory = (request: {
  readonly parent: AbsolutePath;
  readonly prefix: string;
}): Result<AbsolutePath, TemporaryDirectoryRefused> => {
  try {
    const folder = mkdtempSync(path.join({ segments: [request.parent, request.prefix] }));
    if (isAbsolutePath(folder)) return { outcome: "ok", value: folder };
    rmSync(folder, { recursive: true, force: true });
    return createDirectoryFailure({ kind: "path-not-absolute", path: folder });
  } catch (thrown) {
    return createDirectoryFailure(createNodeText({ thrown }));
  }
};

const readTemporaryRoot = (request: {
  readonly outside: AbsolutePath;
}): Result<AbsolutePath, TemporaryDirectoryRefused> => {
  try {
    const temporaryRoot = realpathSync(tmpdir());
    const location = path.relative({ from: realpathSync(request.outside), to: temporaryRoot });
    if (
      location.relation === "within-root" &&
      location.path !== ".." &&
      !location.path.startsWith("../")
    ) {
      return createDirectoryFailure({ kind: "inside-repository" });
    }
    if (isAbsolutePath(temporaryRoot)) return { outcome: "ok", value: temporaryRoot };
    return createDirectoryFailure({ kind: "path-not-absolute", path: temporaryRoot });
  } catch (thrown) {
    return createDirectoryFailure(createNodeText({ thrown }));
  }
};

export const createTemporaryDirectoryOutside = (request: {
  readonly outside: AbsolutePath;
}): Result<AbsolutePath, TemporaryDirectoryRefused> => {
  const temporaryRoot = readTemporaryRoot(request);
  if (temporaryRoot.outcome === "failed") return temporaryRoot;
  return createFreshDirectory({ parent: temporaryRoot.value, prefix: TEMPORARY_PREFIX });
};

const useFolder = <Value, Failure>(request: {
  readonly use: (folder: AbsolutePath) => Result<Value, Failure>;
  readonly folder: AbsolutePath;
}): Result<Value, Failure | TemporaryDirectoryRefused> => {
  try {
    return request.use(request.folder);
  } catch (thrown) {
    return createDirectoryFailure({ kind: "use-threw", text: failureDetailOf({ thrown }) });
  }
};

export const runInFreshDirectory = <Value, Failure>(request: {
  readonly parent: AbsolutePath;
  readonly prefix: string;
  readonly use: (folder: AbsolutePath) => Result<Value, Failure>;
}): Result<Value, Failure | TemporaryDirectoryRefused> => {
  const created = createFreshDirectory(request);
  if (created.outcome === "failed") return created;
  const folder = created.value;
  const used = useFolder({ use: request.use, folder });
  const removed = tree.remove({ path: folder });
  if (used.outcome === "failed") return used;
  return removed.outcome === "failed"
    ? createDirectoryFailure({
        kind: "unremoved",
        path: removed.error.path,
        detail: removed.error.detail,
      })
    : used;
};

export const runInTemporaryDirectory = <Value, Failure>(request: {
  readonly outside: AbsolutePath;
  readonly use: (folder: AbsolutePath) => Result<Value, Failure>;
}): Result<Value, Failure | TemporaryDirectoryRefused> => {
  const temporaryRoot = readTemporaryRoot(request);
  if (temporaryRoot.outcome === "failed") return temporaryRoot;
  return runInFreshDirectory({
    parent: temporaryRoot.value,
    prefix: TEMPORARY_PREFIX,
    use: request.use,
  });
};
