import { z } from "zod";

import type { Result } from "../../../../../domain/result.ts";
import type { DeepReadonly, Equal } from "../../../protocol/runner-module/type-equality.ts";
import type { EslintMajorBoundary } from "./eslint-major-boundary.ts";
import { installedEslint } from "./installed-eslint.ts";

const boundaryModuleSchema = z.object({
  eslintBoundary: z.object({
    nearestLookup: z.object({ flags: z.array(z.string()) }),
    declarationText: z.string(),
    reportDataOf: z.custom<EslintMajorBoundary["reportDataOf"]>(
      (candidate) => typeof candidate === "function",
    ),
  }),
});

export const isBoundaryModuleSchemaEqual: Equal<
  DeepReadonly<z.output<typeof boundaryModuleSchema>["eslintBoundary"]>,
  EslintMajorBoundary
> = true;

const SUPPORTED_MAJORS: ReadonlySet<number> = new Set([9, 10]);

export const eslintBoundaryFor = async (request: {
  readonly version: string;
}): Promise<Result<EslintMajorBoundary, string>> => {
  const major = Number.parseInt(request.version, 10);
  if (!SUPPORTED_MAJORS.has(major)) {
    return { outcome: "failed", error: `no ESLint boundary exists for ESLint ${request.version}` };
  }
  const folder = `eslint-${major}`;
  const loaded: unknown = await import(`./${folder}/eslint-${major}-boundary.ts`);
  const boundary = boundaryModuleSchema.safeParse(loaded);
  return boundary.success
    ? { outcome: "ok", value: boundary.data.eslintBoundary }
    : {
        outcome: "failed",
        error: `the ESLint ${major} boundary is malformed: ${z.prettifyError(boundary.error)}`,
      };
};

export const loadInstalledEslintBoundary = (): Promise<Result<EslintMajorBoundary, string>> =>
  eslintBoundaryFor({ version: installedEslint.ESLint.version });
