import type { RecordsSplit } from "../../../application/ports/records/exception-repository.ts";
import type { SettingsFileWrite } from "../../../application/ports/settings/settings-text.ts";
import type { LoadFailure } from "../../../domain/command-line/load-failure.ts";
import { createRunLoadFailure } from "../../../domain/report/run-load-failure.ts";
import type { Result } from "../../../domain/result.ts";
import type { ProjectionStep } from "../../../domain/runner/projection-step.ts";
import type { ProjectionWrite } from "../../../domain/runner/runner-result-types.ts";
import { createProjectionUnwrittenLine } from "../../printed-report/records/record-command-lines.ts";
import { mapRunLoadFailureToOutcome } from "../run-path/run-load-failure-outcome.ts";
import { type CommandOutcome, loadFailureOutcome } from "./command-outcome.ts";

const recordsSplitText = (request: { readonly split: RecordsSplit }): string => {
  const { split } = request;
  switch (split.effect) {
    case "split":
      return split.writes.map((write) => `${write.path} ${write.effect}\n`).join("");
    case "already-split":
      return `${split.path} already holds the records split: nothing to split\n`;
    case "no-records":
      return `${split.path} holds no records: nothing to split\n`;
  }
};

export const splitRecordsCommandOutcome = (request: {
  readonly result: Result<RecordsSplit, LoadFailure>;
}): CommandOutcome =>
  request.result.outcome === "failed"
    ? loadFailureOutcome({ failure: request.result.error })
    : { code: 0, text: recordsSplitText({ split: request.result.value }) };

const mapLinesToText = (lines: readonly string[]): string =>
  lines.map((line) => `${line}\n`).join("");

export const mapLinesToOutcome = (request: {
  readonly lines: readonly string[];
}): CommandOutcome => ({
  code: 0,
  text: mapLinesToText(request.lines),
});

const mapWritesToLines = (writes: readonly ProjectionWrite[]): readonly string[] =>
  writes.flatMap((write) =>
    write.effect === "unchanged" ? [] : [`${write.path} ${write.effect}`],
  );

export const mapRecordCommandToOutcome = (request: {
  readonly lines: readonly string[];
  readonly projection: ProjectionStep;
  readonly projectCommand: string;
  readonly upgradeCommand: string | undefined;
}): CommandOutcome => {
  const { projection } = request;
  switch (projection.step) {
    case "not-needed":
      return mapLinesToOutcome(request);
    case "projected":
      return {
        code: 0,
        text: mapLinesToText([...request.lines, ...mapWritesToLines(projection.writes)]),
      };
    case "failed": {
      const failed = mapRunLoadFailureToOutcome({
        failure: projection.failure,
        upgradeCommand: request.upgradeCommand,
      });
      return {
        code: failed.code,
        text: mapLinesToText([...request.lines, createProjectionUnwrittenLine(request)]).concat(
          failed.text,
        ),
      };
    }
  }
};

export const mapSettingsFileWriteToOutcome = (request: {
  readonly outcome: CommandOutcome;
  readonly settingsFile: SettingsFileWrite;
  readonly upgradeCommand: string | undefined;
}): CommandOutcome => {
  const { settingsFile } = request;
  switch (settingsFile.written) {
    case "written":
      return request.outcome;
    case "failed": {
      const failed = mapRunLoadFailureToOutcome({
        failure: createRunLoadFailure({ source: settingsFile.failure }),
        upgradeCommand: request.upgradeCommand,
      });
      return { code: failed.code, text: request.outcome.text.concat(failed.text) };
    }
  }
};
