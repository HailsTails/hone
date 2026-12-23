import type { FileTextPort } from "../../src/application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../src/application/ports/host/path-port.ts";
import { SETTINGS_FILE_NAME } from "../../src/domain/settings/settings-file.ts";
import { mapTextToJson } from "../../src/infrastructure/content-files/parsed-json.ts";
import { mapDocumentToSettingsFile } from "../../src/infrastructure/hone-config-file/settings-file.ts";
import type { SampleSettingsPort } from "./sample-settings-port.ts";

export const createSampleSettingsPort = (options: {
  readonly fileText: Pick<FileTextPort, "read" | "write">;
  readonly path: Pick<PathPort, "join">;
}): SampleSettingsPort => ({
  read: (request) => {
    const source = options.path.join({ segments: [request.honeRoot, request.settings] });
    const text = options.fileText.read({ path: source });
    if (text.outcome === "failed") {
      return {
        outcome: "failed",
        error: { kind: "sample-settings-unread", path: source, detail: text.error.detail },
      };
    }
    const document = mapTextToJson({ text: text.value });
    if (document.outcome === "failed") {
      return {
        outcome: "failed",
        error: {
          kind: "sample-settings-refused",
          path: source,
          fault: { kind: "malformed", detail: document.error.text },
        },
      };
    }
    const file = mapDocumentToSettingsFile({ document: document.value });
    return file.outcome === "failed"
      ? {
          outcome: "failed",
          error: { kind: "sample-settings-refused", path: source, fault: file.error },
        }
      : {
          outcome: "ok",
          value: file.value.checks.flatMap(({ state }) =>
            state.state === "run" ? [state.engine] : [],
          ),
        };
  },
  write: (request) => {
    const source = options.path.join({ segments: [request.honeRoot, request.settings] });
    const text = options.fileText.read({ path: source });
    if (text.outcome === "failed") {
      return {
        outcome: "failed",
        error: { kind: "sample-settings-unread", path: source, detail: text.error.detail },
      };
    }
    const destination = options.path.join({ segments: [request.copy, SETTINGS_FILE_NAME] });
    const written = options.fileText.write({ path: destination, text: text.value });
    return written.outcome === "failed"
      ? {
          outcome: "failed",
          error: {
            kind: "sample-settings-unwritten",
            path: destination,
            detail: written.error.detail,
          },
        }
      : { outcome: "ok", value: null };
  },
});
