import type { FileTextPort } from "../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../application/ports/host/path-port.ts";
import type { SettingsTextOf } from "../../application/ports/settings/settings-text.ts";
import { SETTINGS_FILE_NAME } from "../../domain/settings/settings-file.ts";

export const createSettingsTextOf = (options: {
  readonly fileText: Pick<FileTextPort, "read" | "write">;
  readonly path: Pick<PathPort, "join">;
}): SettingsTextOf => {
  const settingsTextOf: SettingsTextOf = ({ repoRoot }) => {
    const path = options.path.join({ segments: [repoRoot, SETTINGS_FILE_NAME] });
    return {
      read: () => {
        const read = options.fileText.read({ path });
        return read.outcome === "failed"
          ? { outcome: "failed", error: { ...read.error, kind: "file-unreadable" } }
          : read;
      },
      write: ({ text }) => {
        const written = options.fileText.write({ path, text });
        return written.outcome === "failed"
          ? { outcome: "failed", error: { ...written.error, kind: "file-unwritable" } }
          : written;
      },
    };
  };
  return settingsTextOf;
};
