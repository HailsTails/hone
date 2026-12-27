import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { VersionOneJsonFailure } from "../../../domain/report/upgrade/version-one-read-failure.ts";
import type { Result } from "../../../domain/result.ts";
import { mapTextToJson } from "../../content-files/parsed-json.ts";

export const SUPPORTED_VERSION = 1;

export type VersionOneJsonText = {
  readonly text: string;
  readonly document: unknown;
};

export const readVersionOneJsonText = (request: {
  readonly fileText: Pick<FileTextPort, "exists" | "read">;
  readonly path: string;
}): Result<VersionOneJsonText, VersionOneJsonFailure> => {
  const text = request.fileText.read({ path: request.path });
  if (text.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "file-unreadable", path: request.path, detail: text.error.detail },
    };
  }
  const parsed = mapTextToJson({ text: text.value });
  if (parsed.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "file-malformed", path: request.path, detail: parsed.error },
    };
  }
  const document = parsed.value;
  if (
    typeof document === "object" &&
    document !== null &&
    "version" in document &&
    document.version !== SUPPORTED_VERSION
  ) {
    return {
      outcome: "failed",
      error: { kind: "unsupported-version", path: request.path, found: document.version },
    };
  }
  return { outcome: "ok", value: { text: text.value, document } };
};

export const readVersionOneJson = (request: {
  readonly fileText: Pick<FileTextPort, "exists" | "read">;
  readonly path: string;
}): Result<unknown, VersionOneJsonFailure> => {
  const read = readVersionOneJsonText(request);
  return read.outcome === "failed" ? read : { outcome: "ok", value: read.value.document };
};
