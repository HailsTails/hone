import type { Result } from "../result.ts";
import type { AbsolutePath } from "./absolute-path-types.ts";
import { isAbsolutePath } from "./absolute-path.ts";
import type { RepoPath } from "./repo-path-types.ts";

const BACKSLASH = "\\";

const BACKSLASH_FORM = /^(?:[A-Za-z]:\\|\\\\)/;

export const NOT_AN_ABSOLUTE_PATH = "not an absolute path";

export type AbsolutePathRefused = { readonly kind: "not-an-absolute-path"; readonly text: string };

export const createAbsolutePath = (request: {
  readonly root: AbsolutePath;
  readonly file: RepoPath;
}): Result<AbsolutePath, AbsolutePathRefused> => {
  const separator = BACKSLASH_FORM.test(request.root) ? BACKSLASH : "/";
  const root = request.root.endsWith(separator) ? request.root.slice(0, -1) : request.root;
  const text = `${root}${separator}${request.file.replaceAll("/", separator)}`;
  return isAbsolutePath(text)
    ? { outcome: "ok", value: text }
    : { outcome: "failed", error: { kind: "not-an-absolute-path", text } };
};
