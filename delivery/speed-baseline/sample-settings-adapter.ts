import type { FileTextPort } from "../../src/application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../src/application/ports/host/path-port.ts";
import { SETTINGS_FILE_NAME } from "../../src/domain/settings/settings-file.ts";
import type { SampleSettingsPort } from "./sample-settings-port.ts";

const SAMPLE_SETTINGS_SEGMENTS: readonly string[] = [
  "delivery",
  "speed-baseline",
  "sample-settings.json",
];

export const createSampleSettingsPort = (options: {
  readonly fileText: Pick<FileTextPort, "read" | "write">;
  readonly path: Pick<PathPort, "join">;
}): SampleSettingsPort => ({
  write: (request) => {
    const source = options.path.join({ segments: [request.honeRoot, ...SAMPLE_SETTINGS_SEGMENTS] });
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
