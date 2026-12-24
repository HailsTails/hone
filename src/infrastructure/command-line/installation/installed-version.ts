import { z } from "zod";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { LoadFailure } from "../../../domain/command-line/load-failure.ts";
import type { Result } from "../../../domain/result.ts";
import { readDocumentFields } from "../../content-files/document-fields.ts";
import { mapTextToJson } from "../../content-files/parsed-json.ts";
import { mapEntryToInstallRoot } from "../../node/modules/install-root.ts";
import { UNLINKED } from "./package-link.ts";
import { mapFailureToShownFailure } from "./shown-path.ts";

const PACKAGE_MANIFEST = "package.json";

const versionedManifestSchema = z.looseObject({ version: z.string() });

const readVersion = (request: {
  readonly path: string;
  readonly text: string;
}): Result<string, LoadFailure> => {
  const json = mapTextToJson(request);
  if (json.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "file-malformed", path: request.path, detail: json.error },
    };
  }
  const manifest = readDocumentFields({ schema: versionedManifestSchema, document: json.value });
  return manifest.outcome === "ok"
    ? { outcome: "ok", value: manifest.value.version }
    : {
        outcome: "failed",
        error: {
          kind: "file-malformed",
          path: request.path,
          detail: { kind: "fields-refused", fields: manifest.error },
        },
      };
};

const versionAt = (request: {
  readonly fileText: FileTextPort;
  readonly path: PathPort;
  readonly moduleUrl: string;
}): Result<string, LoadFailure> => {
  const installRoot = mapEntryToInstallRoot({ ...request, entry: "command" });
  if (installRoot.outcome === "failed") {
    return installRoot;
  }
  const manifestPath = request.path.join({ segments: [installRoot.value, PACKAGE_MANIFEST] });
  const text = request.fileText.read({ path: manifestPath });
  return text.outcome === "failed"
    ? {
        outcome: "failed",
        error: { kind: "file-unreadable", path: manifestPath, detail: text.error.detail },
      }
    : readVersion({ path: manifestPath, text: text.value });
};

export const installedVersionOf = (request: {
  readonly fileText: FileTextPort;
  readonly path: PathPort;
  readonly moduleUrl: string;
}): Result<string, LoadFailure> => {
  const version = versionAt(request);
  return version.outcome === "failed"
    ? {
        outcome: "failed",
        error: mapFailureToShownFailure({
          failure: version.error,
          path: request.path,
          repoRoot: undefined,
          link: UNLINKED,
        }),
      }
    : version;
};
