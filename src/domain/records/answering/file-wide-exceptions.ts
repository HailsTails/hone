import type { CheckNativeException } from "../../runner/check-observations.ts";

type FileWideException = Extract<CheckNativeException, { readonly kind: "inline-disable" }>;

export const filterFileWideExceptions = <Exception extends CheckNativeException>(
  exceptions: readonly Exception[],
): readonly (Exception & FileWideException)[] =>
  exceptions.filter(
    (exception): exception is Exception & FileWideException =>
      exception.kind === "inline-disable" && exception.extent === "to-end-of-file",
  );
