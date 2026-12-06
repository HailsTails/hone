import type { Result } from "../result.ts";
import type { AbsolutePath } from "./absolute-path-types.ts";
import type { StaticAbsoluteRoot } from "./static-absolute-root.ts";

export const POSIX_ROOT_DRIVE_ROOT_OR_SHARE_ROOT =
  /^(?:\/|[A-Za-z]:[\\/]|\\\\[^\\/]+[\\/][^\\/]+[\\/])/;

export const isAbsolutePath = (text: string): text is AbsolutePath =>
  POSIX_ROOT_DRIVE_ROOT_OR_SHARE_ROOT.test(text);

export type AbsoluteRootRefused = { readonly kind: "not-an-absolute-root" };

export const createAbsoluteRoot = <Text extends string>(
  text: StaticAbsoluteRoot<Text>,
): Result<AbsolutePath, AbsoluteRootRefused> =>
  isAbsolutePath(text)
    ? { outcome: "ok", value: text }
    : { outcome: "failed", error: { kind: "not-an-absolute-root" } };
