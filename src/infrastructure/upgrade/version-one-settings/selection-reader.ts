import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { LoadFailure } from "../../../domain/report/load-failure.ts";
import type { Result } from "../../../domain/result.ts";
import type { ConsumerSelectionFile } from "../../../domain/settings/selection/selection-file.ts";
import { readVersionOneJson } from "../../content-files/rule-sets/rule-set-documents.ts";
import { createSelectionFile } from "./selection-file.ts";

export const readSelectionFile = (request: {
  readonly fileText: FileTextPort;
  readonly path: string;
}): Result<ConsumerSelectionFile, LoadFailure> => {
  const document = readVersionOneJson(request);
  return document.outcome === "failed"
    ? document
    : createSelectionFile({ document: document.value, path: request.path });
};
