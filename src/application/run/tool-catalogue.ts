import { SYMPTOM_CATALOGUE_SEGMENTS } from "../../domain/language-layer/symptom-catalogue-location.ts";
import type { SymptomCatalogue } from "../../domain/language-layer/symptom-catalogue.ts";
import type { VersionTwoLoadFailure } from "../../domain/report/load-failure.ts";
import type { RunLoadFailure } from "../../domain/report/run-load-failure.ts";
import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../domain/result.ts";
import { TOOL_RULE_SET } from "../../domain/rule-set/clause-address.ts";
import type { FileTextPort } from "../ports/file-system/file-text-port.ts";
import type { PathPort } from "../ports/host/path-port.ts";
import type { BoundCatalogueOf } from "../ports/symptom-catalogue-repository.ts";

const unreadDetailOf = (request: { readonly error: VersionTwoLoadFailure }): string => {
  const { error } = request;
  return error.kind === "file-unreadable" || error.kind === "file-malformed"
    ? error.detail
    : error.kind;
};

export const toolCatalogueOf = (request: {
  readonly fileText: FileTextPort;
  readonly path: Pick<PathPort, "join">;
  readonly installRoot: AbsolutePath;
  readonly boundCatalogueOf: BoundCatalogueOf;
}): Result<SymptomCatalogue, RunLoadFailure> => {
  const path = request.path.join({
    segments: [request.installRoot, ...SYMPTOM_CATALOGUE_SEGMENTS],
  });
  const held = request.boundCatalogueOf({
    fileText: request.fileText,
    path: request.path,
    ruleSetRoot: request.installRoot,
    ruleSet: TOOL_RULE_SET,
    installRoot: request.installRoot,
    inheritedRecordKinds: [],
  });
  if (held.outcome === "failed") {
    return {
      outcome: "failed",
      error: {
        context: "shared",
        failure: {
          kind: "catalogue-not-read",
          path,
          reason: { reason: "unreadable", detail: unreadDetailOf({ error: held.error }) },
        },
      },
    };
  }
  return held.value.held === "catalogue"
    ? { outcome: "ok", value: held.value.catalogue }
    : {
        outcome: "failed",
        error: {
          context: "shared",
          failure: { kind: "catalogue-not-read", path, reason: { reason: "absent" } },
        },
      };
};
