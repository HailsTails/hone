import type { z } from "zod";

import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../../../application/ports/host/path-port.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import { readDocumentFields } from "../../../../content-files/document-fields.ts";
import { mapTextToJson } from "../../../../content-files/parsed-json.ts";
import { suppressionsFileSchema } from "./eslint-file-schemas.ts";
import { type CheckSubject, repoPathResolved, type ScannedRule } from "./package-script-scanner.ts";

const REPO_ROOT = "repo-root";

export type SuppressionException = {
  readonly kind: "suppression-entry";
  readonly file: RepoPath;
  readonly location: RepoPath;
} & CheckSubject;

const mapRuleIdsToExceptions = (request: {
  readonly ruleIds: readonly string[];
  readonly file: RepoPath;
  readonly location: RepoPath;
  readonly selectedRules: readonly ScannedRule<CheckSubject>[];
}): readonly SuppressionException[] =>
  request.ruleIds.flatMap((ruleId) =>
    request.selectedRules
      .filter((rule) => rule.ruleId === ruleId)
      .map((rule): SuppressionException => ({
        ...rule.subject,
        kind: "suppression-entry",
        file: request.file,
        location: request.location,
      })),
  );

const createAppendedExceptions = (request: {
  readonly entries: Result<readonly SuppressionException[], RunnerFailure>;
  readonly key: string;
  readonly ruleIds: readonly string[];
  readonly baseSegments: readonly string[];
  readonly location: RepoPath;
  readonly selectedRules: readonly ScannedRule<CheckSubject>[];
}): Result<readonly SuppressionException[], RunnerFailure> => {
  if (request.entries.outcome === "failed") {
    return request.entries;
  }
  const file = repoPathResolved({ baseSegments: request.baseSegments, path: request.key });
  if (file.outcome === "failed") {
    return {
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "suppression-outside-repository",
          location: request.location,
          key: request.key,
        },
      },
    };
  }
  return {
    outcome: "ok",
    value: [
      ...request.entries.value,
      ...mapRuleIdsToExceptions({
        ruleIds: request.ruleIds,
        file: file.value,
        location: request.location,
        selectedRules: request.selectedRules,
      }),
    ],
  };
};

const baseSegmentsOf = (request: {
  readonly keysRelativeTo: RepoPath | "repo-root";
}): readonly string[] =>
  request.keysRelativeTo === REPO_ROOT ? [] : request.keysRelativeTo.split("/");

export type SuppressionsFile = z.infer<typeof suppressionsFileSchema>;

export type SuppressionsReader = (request: {
  readonly location: RepoPath;
}) => Result<SuppressionsFile, RunnerFailure>;

export const mapTextToSuppressionsFile = (request: {
  readonly location: RepoPath;
  readonly text: string;
}): Result<SuppressionsFile, RunnerFailure> => {
  const json = mapTextToJson({ text: request.text });
  if (json.outcome === "failed") {
    return {
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "suppressions-unparseable",
          location: request.location,
          detail: json.error,
        },
      },
    };
  }
  const suppressions = readDocumentFields({
    schema: suppressionsFileSchema,
    document: json.value,
  });
  if (suppressions.outcome === "failed") {
    return {
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "suppressions-refused",
          location: request.location,
          fields: suppressions.error,
        },
      },
    };
  }
  return suppressions;
};

export const mapSuppressionsToExceptions = (request: {
  readonly location: RepoPath;
  readonly keysRelativeTo: RepoPath | "repo-root";
  readonly suppressions: SuppressionsFile;
  readonly selectedRules: readonly ScannedRule<CheckSubject>[];
}): Result<readonly SuppressionException[], RunnerFailure> => {
  const baseSegments = baseSegmentsOf({ keysRelativeTo: request.keysRelativeTo });
  return Object.entries(request.suppressions).reduce<
    Result<readonly SuppressionException[], RunnerFailure>
  >(
    (entries, [key, rules]) =>
      createAppendedExceptions({
        entries,
        key,
        ruleIds: Object.keys(rules),
        baseSegments,
        location: request.location,
        selectedRules: request.selectedRules,
      }),
    { outcome: "ok", value: [] },
  );
};

export const createSuppressionsReader =
  (request: {
    readonly fileText: Pick<FileTextPort, "read">;
    readonly path: PathPort;
    readonly repoRoot: AbsolutePath;
  }): SuppressionsReader =>
  ({ location }) => {
    const text = request.fileText.read({
      path: request.path.join({ segments: [request.repoRoot, location] }),
    });
    if (text.outcome === "failed") {
      return {
        outcome: "failed",
        error: { kind: "file-unreadable", file: location, detail: text.error.detail },
      };
    }
    return mapTextToSuppressionsFile({ location, text: text.value });
  };
