import type { AbsolutePath } from "./absolute-path-types.ts";
import { isAbsolutePath } from "./absolute-path.ts";

export const areAbsolutePaths = <Name extends string>(
  paths: Readonly<Record<Name, string>>,
): paths is Readonly<Record<Name, AbsolutePath>> =>
  Object.values<string>(paths).every(isAbsolutePath);
