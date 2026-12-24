import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";

import { failureDetailOf } from "../../../domain/failure-detail.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { isAbsolutePath } from "../../../domain/repository/absolute-path.ts";
import type { Result } from "../../../domain/result.ts";
import { createDefaultPathPort } from "../path-port.ts";
import { createDefaultDirectoryTreePort } from "./directory-tree-port.ts";

type TemporaryDirectoryFailure = {
  readonly kind: "temporary-directory-failed";
  readonly detail: string;
};

const createDirectoryFailure = (
  detail: string,
): { readonly outcome: "failed"; readonly error: TemporaryDirectoryFailure } => ({
  outcome: "failed",
  error: { kind: "temporary-directory-failed", detail },
});

const path = createDefaultPathPort({});
const tree = createDefaultDirectoryTreePort();
const TEMPORARY_PREFIX = "hone-";

export const createFreshDirectory = (request: {
  readonly parent: AbsolutePath;
  readonly prefix: string;
}): Result<AbsolutePath, TemporaryDirectoryFailure> => {
  try {
    const folder = mkdtempSync(path.join({ segments: [request.parent, request.prefix] }));
    if (isAbsolutePath(folder)) return { outcome: "ok", value: folder };
    rmSync(folder, { recursive: true, force: true });
    return createDirectoryFailure(`${folder} is not a usable absolute path`);
  } catch (thrown) {
    return createDirectoryFailure(failureDetailOf({ thrown }));
  }
};

const readTemporaryRoot = (request: {
  readonly outside: AbsolutePath;
}): Result<AbsolutePath, TemporaryDirectoryFailure> => {
  try {
    const temporaryRoot = realpathSync(tmpdir());
    const location = path.relative({ from: realpathSync(request.outside), to: temporaryRoot });
    if (
      location.relation === "within-root" &&
      location.path !== ".." &&
      !location.path.startsWith("../")
    ) {
      return createDirectoryFailure(
        "The system temporary directory must be outside the checked repository",
      );
    }
    if (isAbsolutePath(temporaryRoot)) return { outcome: "ok", value: temporaryRoot };
    return createDirectoryFailure(`${temporaryRoot} is not a usable absolute path`);
  } catch (thrown) {
    return createDirectoryFailure(failureDetailOf({ thrown }));
  }
};

export const createTemporaryDirectoryOutside = (request: {
  readonly outside: AbsolutePath;
}): Result<AbsolutePath, TemporaryDirectoryFailure> => {
  const temporaryRoot = readTemporaryRoot(request);
  if (temporaryRoot.outcome === "failed") return temporaryRoot;
  return createFreshDirectory({ parent: temporaryRoot.value, prefix: TEMPORARY_PREFIX });
};

const useFolder = <Value, Failure>(request: {
  readonly use: (folder: AbsolutePath) => Result<Value, Failure>;
  readonly folder: AbsolutePath;
}): Result<Value, Failure | TemporaryDirectoryFailure> => {
  try {
    return request.use(request.folder);
  } catch (thrown) {
    return createDirectoryFailure(failureDetailOf({ thrown }));
  }
};

export const withFreshDirectory = <Value, Failure>(request: {
  readonly parent: AbsolutePath;
  readonly prefix: string;
  readonly use: (folder: AbsolutePath) => Result<Value, Failure>;
}): Result<Value, Failure | TemporaryDirectoryFailure> => {
  const created = createFreshDirectory(request);
  if (created.outcome === "failed") return created;
  const folder = created.value;
  const used = useFolder({ use: request.use, folder });
  const removed = tree.remove({ path: folder });
  if (used.outcome === "failed") return used;
  return removed.outcome === "failed" ? createDirectoryFailure(removed.error.detail) : used;
};

export const withTemporaryDirectory = <Value, Failure>(request: {
  readonly outside: AbsolutePath;
  readonly use: (folder: AbsolutePath) => Result<Value, Failure>;
}): Result<Value, Failure | TemporaryDirectoryFailure> => {
  const temporaryRoot = readTemporaryRoot(request);
  if (temporaryRoot.outcome === "failed") return temporaryRoot;
  return withFreshDirectory({
    parent: temporaryRoot.value,
    prefix: TEMPORARY_PREFIX,
    use: request.use,
  });
};
