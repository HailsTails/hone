import type { CheckNativeException } from "../../runner/check-observations.ts";

type FileWideException = Extract<CheckNativeException, { readonly kind: "inline-disable" }>;

export const filterFileWideExceptions = (
  exceptions: readonly CheckNativeException[],
): readonly FileWideException[] =>
  exceptions.flatMap((exception) =>
    exception.kind === "inline-disable" && exception.extent === "to-end-of-file" ? [exception] : [],
  );
