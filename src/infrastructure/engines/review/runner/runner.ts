import type { NamedEngineRunRequest } from "../../../../application/ports/engine/engine-run.ts";
import type { FileTextPort } from "../../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../../application/ports/host/path-port.ts";
import type { ProjectionEntry } from "../../../../domain/runner/checks-run-report.ts";
import { mapCommittedToCurrency } from "../../../../domain/runner/projection-currency.ts";
import { createManifestReader, linkOver } from "../../../command-line/installation/package-link.ts";
import { createDefaultFileTextPort } from "../../../node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../../../node/path-port.ts";
import type { RunnerFileScope } from "../../protocol/checks/checks-runner-module-schema.ts";
import type {
  ChecksRunProjection,
  NamedChecksRunner,
} from "../../protocol/checks/checks-runner-types.ts";
import { createReviewProjectionText, REVIEW_PROJECTION } from "./review-projection.ts";

type ReviewRunnerPorts = {
  readonly fileText: Pick<FileTextPort, "read">;
  readonly path: PathPort;
};

const createProjectedText = (request: {
  readonly ports: ReviewRunnerPorts;
  readonly run: NamedEngineRunRequest;
}): string =>
  createReviewProjectionText({
    path: request.ports.path,
    repoRoot: request.run.repoRoot,
    installRoot: request.run.installRoot,
    link: linkOver({
      path: request.ports.path,
      manifestAt: createManifestReader(request.ports),
      repoRoot: request.run.repoRoot,
      installRoot: request.run.installRoot,
    }),
    checks: request.run.checks ?? [],
    bindings: request.run.bindings,
  });

const observeProjection = (request: {
  readonly ports: ReviewRunnerPorts;
  readonly run: NamedEngineRunRequest;
}): ChecksRunProjection => {
  const projectionFile = REVIEW_PROJECTION;
  const committed = request.ports.fileText.read({
    path: request.ports.path.join({ segments: [request.run.repoRoot, projectionFile] }),
  });
  if (committed.outcome === "failed") return { projection: "missing", projectionFile };
  const currency = mapCommittedToCurrency({
    projected: { file: projectionFile, text: createProjectedText(request) },
    committed: committed.value,
  });
  return { projection: currency, projectionFile };
};

export const createReviewRunner = (
  ports: ReviewRunnerPorts,
): NamedChecksRunner & {
  readonly fileScope: RunnerFileScope;
  readonly projectedKinds: readonly [];
} => ({
  fileScope: "none",
  projectedKinds: [],
  run: async (run) => ({
    outcome: "ok",
    value: {
      ...observeProjection({ ports, run }),
      slices: [],
      unprojectedFolders: [],
      misnamedRuleIds: [],
      hits: [],
      measured: [],
      inapplicable: [],
      nativeExceptions: [],
    },
  }),
  conform: async ({ bindings, cases }) => ({
    outcome: "ok",
    value: bindings.flatMap((binding) =>
      cases.map((sourceCase) => ({
        check: binding.address,
        caseName: sourceCase.name,
        flaggedLines: [],
      })),
    ),
  }),
  project: async (run) => {
    const entries: readonly ProjectionEntry[] = [
      { kind: "write", file: REVIEW_PROJECTION, text: createProjectedText({ ports, run }) },
    ];
    return { outcome: "ok", value: entries };
  },
});

export const namedChecksRunner = createReviewRunner({
  fileText: createDefaultFileTextPort({}),
  path: createDefaultPathPort({}),
});
