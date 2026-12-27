import type { SettingsFileWrite } from "../../../application/ports/settings/settings-text.ts";
import { createRunLoadFailure } from "../../../domain/report/run-load-failure.ts";
import type { ProjectionStep } from "../../../domain/runner/projection-step.ts";
import type { ProjectionWrite } from "../../../domain/runner/runner-result-types.ts";
import { createProjectionUnwrittenLine } from "../../printed-report/records/record-command-lines.ts";
import type { ShownRequest } from "../installation/shown-path.ts";
import { mapRunLoadFailureToOutcome } from "../run-path/run-load-failure-outcome.ts";
import type { CommandOutcome } from "./command-outcome.ts";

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
  readonly shown: ShownRequest;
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
        shown: request.shown,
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
  readonly shown: ShownRequest;
}): CommandOutcome => {
  const { settingsFile } = request;
  switch (settingsFile.written) {
    case "written":
      return request.outcome;
    case "failed": {
      const failed = mapRunLoadFailureToOutcome({
        failure: createRunLoadFailure({ source: settingsFile.failure }),
        upgradeCommand: request.upgradeCommand,
        shown: request.shown,
      });
      return { code: failed.code, text: request.outcome.text.concat(failed.text) };
    }
  }
};
