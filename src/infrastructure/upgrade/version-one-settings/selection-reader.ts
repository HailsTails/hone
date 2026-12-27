import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { StatedSetting } from "../../../application/ports/settings/settings-file-format.ts";
import type { UpgradeLoadFailure } from "../../../domain/report/upgrade/version-one-load-failure.ts";
import type { Result } from "../../../domain/result.ts";
import type { ConsumerSelectionFile } from "../../../domain/settings/upgrade/selection/selection-file.ts";
import {
  readVersionOneJson,
  readVersionOneJsonText,
} from "../../content-files/rule-sets/rule-set-documents.ts";
import { createSelectionFile, createStatedSettings } from "./selection-file.ts";

export type VersionOneSettingsText = {
  readonly file: ConsumerSelectionFile;
  readonly stated: readonly StatedSetting[];
  readonly text: string;
};

export const readSelectionFile = (request: {
  readonly fileText: FileTextPort;
  readonly path: string;
}): Result<ConsumerSelectionFile, UpgradeLoadFailure> => {
  const document = readVersionOneJson(request);
  return document.outcome === "failed"
    ? document
    : createSelectionFile({ document: document.value, path: request.path });
};

export const readVersionOneSettingsText = (request: {
  readonly fileText: FileTextPort;
  readonly path: string;
}): Result<VersionOneSettingsText, UpgradeLoadFailure> => {
  const read = readVersionOneJsonText(request);
  if (read.outcome === "failed") {
    return read;
  }
  const file = createSelectionFile({ document: read.value.document, path: request.path });
  return file.outcome === "failed"
    ? file
    : {
        outcome: "ok",
        value: {
          file: file.value,
          stated: createStatedSettings({ document: read.value.document }),
          text: read.value.text,
        },
      };
};
