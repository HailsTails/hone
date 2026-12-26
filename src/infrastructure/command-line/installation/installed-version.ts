import { z } from "zod";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { LoadFailure } from "../../../domain/report/load-failure.ts";
import type { Result } from "../../../domain/result.ts";
import { parsedJson } from "../../content-files/parsed-json.ts";
import { mapEntryToInstallRoot } from "../../node/modules/install-root.ts";
import { UNLINKED } from "./package-link.ts";
import { mapFailureToShown } from "./shown-path.ts";

const PACKAGE_MANIFEST = "package.json";

const versionedManifestSchema = z.looseObject({ version: z.string() });

const versionIn = (request: {
  readonly path: string;
  readonly text: string;
}): Result<string, LoadFailure> => {
  const json = parsedJson(request);
  if (json.outcome === "failed") {
    return {
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: request.path,
        detail: {
          kind: "unconverted",
          text: `${PACKAGE_MANIFEST} is not valid JSON: ${json.error}`,
        },
      },
    };
  }
  const manifest = versionedManifestSchema.safeParse(json.value);
  return manifest.success
    ? { outcome: "ok", value: manifest.data.version }
    : {
        outcome: "failed",
        error: {
          kind: "file-malformed",
          path: request.path,
          detail: { kind: "unconverted", text: `${PACKAGE_MANIFEST} holds no version` },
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
    : versionIn({ path: manifestPath, text: text.value });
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
        error: mapFailureToShown({
          failure: version.error,
          path: request.path,
          repoRoot: undefined,
          link: UNLINKED,
        }),
      }
    : version;
};
