import { z } from "zod";

import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import { failureDetailOf } from "../../../../../domain/failure-detail.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import { createDefaultPathPort } from "../../../../node/path-port.ts";

export const OXLINT_SUPPRESSIONS = "oxlint-suppressions.json";

const path = createDefaultPathPort({});
const suppressionCounts = z.record(
  z.string(),
  z.record(z.string(), z.object({ count: z.number().int().nonnegative().default(0) })),
);

export type SuppressionCounts = z.output<typeof suppressionCounts>;

export const readSuppressions = (request: {
  readonly repoRoot: AbsolutePath;
  readonly fileText: Pick<FileTextPort, "read" | "exists">;
  readonly location: RepoPath;
  readonly linted: readonly string[];
}): Result<SuppressionCounts, RunnerFailure> => {
  if (request.linted.length === 0) return { outcome: "ok", value: {} };
  const file = path.join({ segments: [request.repoRoot, request.location] });
  if (request.fileText.exists({ path: file }) === "absent") return { outcome: "ok", value: {} };
  const read = request.fileText.read({ path: file });
  if (read.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "file-unreadable", file: request.location, detail: read.error.detail },
    };
  }
  try {
    return { outcome: "ok", value: suppressionCounts.parse(JSON.parse(read.value)) };
  } catch (thrown) {
    return {
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "unconverted",
          text: `${request.location}: ${failureDetailOf({ thrown })}`,
        },
      },
    };
  }
};
