import { z } from "zod";

import type { Result } from "../../../../../domain/result.ts";
import type { EslintMajorUnsupported } from "../../../../../domain/runner/tool-fault.ts";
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

export const loadEslintBoundary = async (request: {
  readonly version: string;
}): Promise<Result<EslintMajorBoundary, EslintMajorUnsupported>> => {
  const major = Number.parseInt(request.version, 10);
  if (!SUPPORTED_MAJORS.has(major)) {
    return {
      outcome: "failed",
      error: { kind: "eslint-major-unsupported", version: request.version },
    };
  }
  const folder = `eslint-${major}`;
  const loaded: unknown = await import(`./${folder}/eslint-${major}-boundary.ts`);
  return { outcome: "ok", value: boundaryModuleSchema.parse(loaded).eslintBoundary };
};

export const loadInstalledEslintBoundary = (): Promise<
  Result<EslintMajorBoundary, EslintMajorUnsupported>
> => loadEslintBoundary({ version: installedEslint.ESLint.version });
