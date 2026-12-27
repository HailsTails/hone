import type { PathPort } from "../../../../../application/ports/host/path-port.ts";
import { gatheredOutcomes, listedOutcome } from "../../../../../domain/gathered-outcomes.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type {
  CheckHit,
  CheckMeasurement,
  CheckNativeException,
} from "../../../../../domain/runner/check-observations.ts";
import type { RunnerOutcome } from "../../../../../domain/runner/runner-failure.ts";
import type { TestFiles } from "../../../../../domain/settings/test-files.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import type {
  MisnamedRuleId,
  SelectedNamedCheck,
  VersionOneRuleId,
} from "../checks-runner/checks-run-types.ts";
import { mapFileToReachedChecks } from "../checks-runner/checks-selection.ts";
import type { LintedFile } from "../toolchain/eslint-instance.ts";
import { mapRuleHitsToCheckHits } from "./check-hits.ts";
import { createNamedMessageReading } from "./lint-hits.ts";
import { misnamedRuleIdsIn } from "./misnamed-rule-ids.ts";
import type { LinesReader } from "./source-lines.ts";

type FileRequest = {
  readonly linted: LintedFile;
  readonly path: PathPort;
  readonly repoRoot: AbsolutePath;
  readonly sourceLines: LinesReader;
  readonly selected: readonly SelectedNamedCheck[];
  readonly testFiles: TestFiles;
  readonly checkRuleIds: readonly string[];
  readonly versionOneRuleIds: readonly VersionOneRuleId[];
};

const createOutsideFailure = (request: {
  readonly linted: LintedFile;
}): RunnerOutcome<RepoPath> => ({
  outcome: "failed",
  error: {
    kind: "tool-failed",
    detail: { kind: "linted-outside-repository", path: request.linted.filePath },
  },
});

const mapLintedToRepoPath = (
  request: Pick<FileRequest, "linted" | "path" | "repoRoot">,
): RunnerOutcome<RepoPath> => {
  const location = request.path.relative({ from: request.repoRoot, to: request.linted.filePath });
  if (location.relation === "different-root") {
    return createOutsideFailure(request);
  }
  const file = repoPathSchema.safeParse(location.path);
  return file.success ? { outcome: "ok", value: file.data } : createOutsideFailure(request);
};

export const parseableFile = (
  request: Pick<FileRequest, "linted" | "path" | "repoRoot">,
): RunnerOutcome<RepoPath> => {
  const file = mapLintedToRepoPath(request);
  if (file.outcome === "failed") {
    return file;
  }
  const fatal = request.linted.messages.find((message) => message.fatal === true);
  return fatal === undefined
    ? file
    : {
        outcome: "failed",
        error: { kind: "file-unparseable", file: file.value, detail: fatal.message },
      };
};

type NamedFileFindings = {
  readonly hits: readonly CheckHit[];
  readonly nativeExceptions: readonly CheckNativeException[];
  readonly measured: readonly CheckMeasurement[];
  readonly inapplicable: readonly CheckMeasurement[];
  readonly misnamedRuleIds: readonly MisnamedRuleId[];
};

export const createNamedLintedFindings = (
  request: FileRequest,
): RunnerOutcome<NamedFileFindings> => {
  const parsed = parseableFile(request);
  if (parsed.outcome === "failed") return parsed;
  const file = parsed.value;
  const messages = request.linted.messages;
  const selected = mapFileToReachedChecks({
    selected: request.selected,
    file,
    testFiles: request.testFiles,
  }).map(({ address, ruleId, reported }) => ({ ruleId, check: address, reported }));
  const reached = new Set(selected.map(({ check }) => check));
  const read = gatheredOutcomes({
    outcomes: selected.map((rule) =>
      listedOutcome({ outcome: createNamedMessageReading({ file, messages, selected: [rule] }) }),
    ),
  });
  if (read.outcome === "failed") return read;
  const ruleHits = read.value.flatMap((observed) => observed.ruleHits);
  const lines: RunnerOutcome<readonly string[]> =
    ruleHits.length === 0 ? { outcome: "ok", value: [] } : request.sourceLines({ file });
  if (lines.outcome === "failed") return lines;
  const checked = messages.some(({ ruleId }) => ruleId === null) ? [] : [...reached];
  const outside = new Set(request.selected.map(({ address }) => address)).difference(reached);
  return {
    outcome: "ok",
    value: {
      hits: mapRuleHitsToCheckHits({ file, ruleHits, lines: lines.value }),
      nativeExceptions: read.value.flatMap((observed) => observed.nativeExceptions),
      measured: checked.map((check) => ({ check, file })),
      inapplicable: [...outside].map((check) => ({ check, file })),
      misnamedRuleIds: misnamedRuleIdsIn({
        file,
        messages,
        checkRuleIds: request.checkRuleIds,
        versionOneRuleIds: request.versionOneRuleIds,
      }),
    },
  };
};
