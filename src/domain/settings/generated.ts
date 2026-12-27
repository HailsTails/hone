import { createGlobExpression } from "../glob-expression.ts";
import type { CheckAddressText } from "../language-layer/check-address-text.ts";
import type { GeneratedFiles } from "./conventions.ts";

export const mapFileToGeneratedFiles = (request: {
  readonly generated: readonly GeneratedFiles[];
  readonly file: string;
}): GeneratedFiles | undefined =>
  request.generated.find(({ files }) =>
    files.some((glob) => createGlobExpression(glob).test(request.file)),
  );

export const mapPairToGeneratedScope = (request: {
  readonly readers: ReadonlySet<CheckAddressText>;
  readonly generated: readonly GeneratedFiles[];
  readonly check: CheckAddressText;
  readonly file: string;
}): "generated" | "authored" =>
  request.readers.has(request.check) &&
  mapFileToGeneratedFiles({ generated: request.generated, file: request.file }) !== undefined
    ? "generated"
    : "authored";
