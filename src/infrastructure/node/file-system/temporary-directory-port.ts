import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";

import type { TemporaryDirectoryFailure } from "../../../application/ports/file-system/temporary-directory-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { isAbsolutePath } from "../../../domain/repository/absolute-path.ts";
import type { Result } from "../../../domain/result.ts";
import { createNodeText } from "../node-text.ts";
import { createDefaultPathPort } from "../path-port.ts";
import { createDefaultDirectoryTreePort } from "./directory-tree-port.ts";

const path = createDefaultPathPort({});
const tree = createDefaultDirectoryTreePort();

export const createFreshDirectory = (request: {
  readonly parent: AbsolutePath;
  readonly prefix: string;
}): Result<AbsolutePath, TemporaryDirectoryFailure> => {
  try {
    const folder = mkdtempSync(path.join({ segments: [request.parent, request.prefix] }));
    if (isAbsolutePath(folder)) return { outcome: "ok", value: folder };
    rmSync(folder, { recursive: true, force: true });
    return { outcome: "failed", error: { kind: "path-not-absolute", path: folder } };
  } catch (thrown) {
    return {
      outcome: "failed",
      error: createNodeText({ thrown }),
    };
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
      return {
        outcome: "failed",
        error: { kind: "inside-repository" },
      };
    }
    if (isAbsolutePath(temporaryRoot)) return { outcome: "ok", value: temporaryRoot };
    return {
      outcome: "failed",
      error: { kind: "path-not-absolute", path: temporaryRoot },
    };
  } catch (thrown) {
    return {
      outcome: "failed",
      error: createNodeText({ thrown }),
    };
  }
};

export const createTemporaryDirectoryOutside = (request: {
  readonly outside: AbsolutePath;
}): Result<AbsolutePath, TemporaryDirectoryFailure> => {
  const temporaryRoot = readTemporaryRoot(request);
  if (temporaryRoot.outcome === "failed") return temporaryRoot;
  return createFreshDirectory({ parent: temporaryRoot.value, prefix: "hone-" });
};

type TemporaryFolderFailure = {
  readonly kind: "temporary-directory-failed";
  readonly failure: TemporaryDirectoryFailure;
};

const createFolderFailure = (
  failure: TemporaryDirectoryFailure,
): { readonly outcome: "failed"; readonly error: TemporaryFolderFailure } => ({
  outcome: "failed",
  error: { kind: "temporary-directory-failed", failure },
});

export const runInTemporaryDirectory = <Value, Failure>(request: {
  readonly outside: AbsolutePath;
  readonly use: (folder: AbsolutePath) => Result<Value, Failure>;
}): Result<Value, Failure | TemporaryFolderFailure> => {
  const created = createTemporaryDirectoryOutside(request);
  if (created.outcome === "failed") return createFolderFailure(created.error);
  const folder = created.value;
  try {
    const used = request.use(folder);
    const removed = tree.remove({ path: folder });
    if (used.outcome === "failed") return used;
    return removed.outcome === "failed"
      ? createFolderFailure({
          kind: "unremoved",
          path: removed.error.path,
          detail: removed.error.detail,
        })
      : used;
  } finally {
    tree.remove({ path: folder });
  }
};
