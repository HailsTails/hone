import { z } from "zod";

import type { NamedWalkerRunRequest } from "../../../../application/ports/engine/engine-run.ts";
import type { EntryKindPort } from "../../../../application/ports/file-system/entry-kind-port.ts";
import type { FileTextPort } from "../../../../application/ports/file-system/file-text-port.ts";
import type { ModuleLoaderPort } from "../../../../application/ports/host/module-loader-port.ts";
import type { PathPort } from "../../../../application/ports/host/path-port.ts";
import { gatheredOutcomes } from "../../../../domain/gathered-outcomes.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../domain/repository/changed-files.ts";
import type { RepoPath } from "../../../../domain/repository/repo-path-types.ts";
import { VENDORED_CHANGES_WITHOUT_BASE } from "../../../../domain/repository/vendored-changes.ts";
import type { AlongsideFile, SourceCase } from "../../../../domain/rule-set/rule-set-types.ts";
import type { CheckBinding } from "../../../../domain/runner/check-binding.ts";
import type { CheckHit, CheckMeasurement } from "../../../../domain/runner/check-observations.ts";
import {
  mapFailureToFailures,
  type RunnerOutcome,
} from "../../../../domain/runner/runner-failure.ts";
import type { CheckCaseVerdict } from "../../../../domain/runner/runner-result-types.ts";
import type { AssessingRun } from "../../../../domain/settings/assessment.ts";
import { USUAL_FIXTURE_FOLDERS } from "../../../../domain/settings/conventions.ts";
import { DEFAULT_TEST_FILES } from "../../../../domain/settings/test-files.ts";
import { checkHitSchema } from "../../protocol/checks/check-wire.ts";
import type {
  NamedChecksRunner,
  NamedChecksRunReport,
} from "../../protocol/checks/checks-runner-types.ts";
import { createRunnerResultSchema } from "../../protocol/runner-module/runner-result-schema.ts";
import { createHitsInSourceOrder } from "./hit-order.ts";
import { observeTypedFiles } from "./observe-typed-files.ts";
import { observeWalkerFile } from "./observe-walker-file.ts";
import type { DirectiveEscape } from "./pieces/type-directives.ts";
import { createWalkerBinding, mapWalkerBindingToEscape } from "./pieces/walker-binding.ts";
import { CASE_ROOT, portsDisk, textsDisk } from "./pieces/walker-disk.ts";
import type { WalkerFile, WalkerRepository } from "./pieces/walker-piece.ts";
import {
  createConventionsByReaders,
  type MapBindingsToConventions,
  mapPieceToRoot,
  type PreparedWalkerPiece,
  prepareWalkerPieces,
  type SelectedWalkerBinding,
} from "./prepare-walker-pieces.ts";
import {
  createReadCaseCoverage,
  createReadRepositoryCoverage,
  type ReadTypeCoverage,
} from "./toolchain/type-coverage.ts";
import type { TypeScriptParsePort } from "./toolchain/typescript-parse.ts";
import {
  createPieceInvalidFailure,
  createPiecesOnOldNamesFailure,
  createPieceThrewFailure,
  readPieceAnswer,
} from "./walker-piece-failure.ts";

type WalkerPorts = {
  readonly fileText: FileTextPort;
  readonly modules: ModuleLoaderPort;
  readonly path: PathPort;
  readonly parse: TypeScriptParsePort;
  readonly entryKind: EntryKindPort;
};

type WalkerRunReport = Pick<
  NamedChecksRunReport,
  "hits" | "nativeExceptions" | "measured" | "inapplicable" | "withoutTypes"
>;

type SettledBindings = {
  readonly selected: readonly SelectedWalkerBinding[];
  readonly escapes: readonly DirectiveEscape[];
};

const finishedHitsSchema = createRunnerResultSchema({ value: z.array(checkHitSchema).readonly() });

const createSettledBinding = (request: {
  readonly binding: CheckBinding;
  readonly path: PathPort;
}): RunnerOutcome<readonly SettledBindings[]> => {
  const walkerBinding = createWalkerBinding(request);
  if (walkerBinding.outcome === "failed") {
    return createPieceInvalidFailure({
      pieceRoot: request.binding.pieceRoot,
      fault: { kind: "settings-refused", fields: walkerBinding.error },
    });
  }
  return {
    outcome: "ok",
    value: [
      {
        selected: [
          {
            binding: request.binding,
            modulePath: request.path.join({
              segments: [request.binding.pieceRoot, walkerBinding.value.settings.module],
            }),
          },
        ],
        escapes: [mapWalkerBindingToEscape({ walkerBinding: walkerBinding.value })],
      },
    ],
  };
};

const settledBindings = (request: {
  readonly bindings: readonly CheckBinding[];
  readonly path: PathPort;
}): RunnerOutcome<SettledBindings> => {
  const settled = gatheredOutcomes({
    outcomes: request.bindings.map((binding) =>
      createSettledBinding({ binding, path: request.path }),
    ),
  });
  if (settled.outcome === "failed") return settled;
  return {
    outcome: "ok",
    value: {
      selected: settled.value.flatMap((entry) => entry.selected),
      escapes: settled.value
        .flatMap((entry) => entry.escapes)
        .filter((directiveEscape) => directiveEscape.directives.length > 0),
    },
  };
};

type PreparedPieces = {
  readonly pieces: readonly PreparedWalkerPiece[];
  readonly escapes: readonly DirectiveEscape[];
};

const preparePieces = (request: {
  readonly ports: WalkerPorts;
  readonly bindings: readonly CheckBinding[];
  readonly repository: WalkerRepository;
  readonly mapBindingsToConventions: MapBindingsToConventions;
}): Promise<RunnerOutcome<PreparedPieces>> => {
  const settled = settledBindings({ bindings: request.bindings, path: request.ports.path });
  if (settled.outcome === "failed") return Promise.resolve(settled);
  return prepareWalkerPieces({
    selected: settled.value.selected,
    repository: request.repository,
    mapBindingsToConventions: request.mapBindingsToConventions,
    syntaxApi: request.ports.parse.syntaxApi,
    modules: request.ports.modules,
  }).then((pieces) =>
    pieces.outcome === "failed"
      ? pieces
      : { outcome: "ok", value: { pieces: pieces.value, escapes: settled.value.escapes } },
  );
};

const observedReport = (request: {
  readonly ports: WalkerPorts;
  readonly prepared: PreparedPieces;
  readonly bindings: readonly CheckBinding[];
  readonly file: WalkerFile;
}): RunnerOutcome<readonly WalkerRunReport[]> => {
  const observed = observeWalkerFile({
    file: request.file,
    pieces: request.prepared.pieces,
    parse: request.ports.parse,
    escapes: request.prepared.escapes,
  });
  if (observed.outcome === "failed") return observed;
  return {
    outcome: "ok",
    value: [
      {
        hits: createHitsInSourceOrder({ bindings: request.bindings, hits: observed.value.hits }),
        nativeExceptions: observed.value.nativeExceptions,
        inapplicable: observed.value.inapplicable.map((check) => ({
          check,
          file: request.file.file,
        })),
        measured: observed.value.applicable.map((check): CheckMeasurement => ({
          check,
          file: request.file.file,
        })),
      },
    ],
  };
};

const readFinishedHits = (request: {
  readonly piece: PreparedWalkerPiece;
}): RunnerOutcome<readonly CheckHit[]> => {
  const pieceRoot = mapPieceToRoot(request.piece);
  try {
    const answer = readPieceAnswer({
      pieceRoot,
      contract: "hits",
      schema: finishedHitsSchema,
      answer: request.piece.check.readHits(),
    });
    return answer.outcome === "failed" ? answer : answer.value;
  } catch (thrown) {
    return createPieceThrewFailure({ pieceRoot, thrown });
  }
};

const mapObservedToReport = (request: {
  readonly ports: WalkerPorts;
  readonly prepared: PreparedPieces;
  readonly bindings: readonly CheckBinding[];
  readonly files: readonly WalkerFile[];
}): RunnerOutcome<WalkerRunReport> => {
  const { pieces: prepared, escapes } = request.prepared;
  const untyped = prepared.filter(({ typeNeed }) => typeNeed !== "needs-types");
  const observed: RunnerOutcome<readonly WalkerRunReport[]>[] = [];
  request.files.some((file) => {
    const fileReport = observedReport({
      ...request,
      prepared: { pieces: untyped, escapes },
      file,
    });
    observed.push(fileReport);
    return fileReport.outcome === "failed" && fileReport.error.kind !== "pieces-on-old-names";
  });
  const pieces = observed.flatMap((fileReport) =>
    fileReport.outcome === "failed" && fileReport.error.kind === "pieces-on-old-names"
      ? fileReport.error.pieces
      : [],
  );
  if (pieces.length > 0) return createPiecesOnOldNamesFailure({ pieces });
  const fromFiles = gatheredOutcomes({ outcomes: observed });
  if (fromFiles.outcome === "failed") return fromFiles;
  return {
    outcome: "ok",
    value: {
      hits: fromFiles.value.flatMap((report) => report.hits),
      nativeExceptions: fromFiles.value.flatMap((report) => report.nativeExceptions),
      measured: fromFiles.value.flatMap((report) => report.measured),
      inapplicable: fromFiles.value.flatMap((report) => report.inapplicable),
    },
  };
};

type TypedReading = {
  readonly files: readonly WalkerFile[];
  readonly readTypeCoverage: ReadTypeCoverage;
  readonly typedChecks: AssessingRun | undefined;
};

const mapPreparedToReport = (request: {
  readonly ports: WalkerPorts;
  readonly prepared: PreparedPieces;
  readonly bindings: readonly CheckBinding[];
  readonly files: readonly WalkerFile[];
  readonly typed: TypedReading;
}): RunnerOutcome<WalkerRunReport> => {
  const { bindings, prepared, typed } = request;
  const untypedReport = mapObservedToReport(request);
  if (untypedReport.outcome === "failed") return untypedReport;
  const typedPieces = prepared.pieces.filter(({ typeNeed }) => typeNeed === "needs-types");
  const typedReport = observeTypedFiles({ ...typed, bindings, pieces: typedPieces });
  if (typedReport.outcome === "failed") return typedReport;
  const finished = gatheredOutcomes({
    outcomes: prepared.pieces.map((piece) => readFinishedHits({ piece })),
  });
  if (finished.outcome === "failed") return finished;
  const { hits, nativeExceptions, measured, inapplicable } = untypedReport.value;
  return {
    outcome: "ok",
    value: {
      hits: [...hits, ...typedReport.value.hits, ...finished.value],
      nativeExceptions,
      measured: [...measured, ...typedReport.value.measured],
      inapplicable: [...inapplicable, ...typedReport.value.inapplicable],
      ...(typedPieces.length === 0 ? {} : { withoutTypes: typedReport.value.withoutTypes }),
    },
  };
};

const repositoryFile = (request: {
  readonly ports: WalkerPorts;
  readonly repoRoot: string;
  readonly file: RepoPath;
}): WalkerFile => ({
  file: request.file,
  readText: () => {
    const text = request.ports.fileText.read({
      path: request.ports.path.join({ segments: [request.repoRoot, request.file] }),
    });
    if (text.outcome === "failed") {
      return {
        outcome: "failed",
        error: { kind: "file-unreadable", file: request.file, detail: text.error.detail },
      };
    }
    return text;
  },
});

const runOverRepository = (request: {
  readonly ports: WalkerPorts;
  readonly run: NamedWalkerRunRequest;
}): Promise<RunnerOutcome<WalkerRunReport>> => {
  const repository: WalkerRepository = {
    files: request.run.trackedPaths,
    readPresence: ({ file }) =>
      request.ports.fileText.exists({
        path: request.ports.path.join({ segments: [request.run.repoRoot, file] }),
      }),
    disk: portsDisk({
      root: request.run.repoRoot,
      entryKind: request.ports.entryKind,
      fileText: request.ports.fileText,
      readRealPath: ({ path }) => request.ports.parse.syntaxApi.sys.realpath?.(path) ?? path,
    }),
    testFiles: request.run.testFiles,
    readChangedFiles: request.run.readChangedFiles,
  };
  return preparePieces({
    ports: request.ports,
    bindings: request.run.bindings,
    repository,
    mapBindingsToConventions: createConventionsByReaders({
      layers: request.run.layers,
      uncheckedFiles: request.run.uncheckedPaths,
      generated: request.run.generated,
      fixtures: request.run.fixtures,
      readVendoredChanges: request.run.readVendoredChanges,
    }),
  }).then((prepared) => {
    if (prepared.outcome === "failed") return prepared;
    const files = request.run.trackedPaths.map((file) =>
      repositoryFile({ ports: request.ports, repoRoot: request.run.repoRoot, file }),
    );
    const unchecked = new Set(request.run.uncheckedPaths);
    return mapPreparedToReport({
      ports: request.ports,
      prepared: prepared.value,
      bindings: request.run.bindings,
      files,
      typed: {
        files: files.filter(({ file }) => !unchecked.has(file)),
        readTypeCoverage: createReadRepositoryCoverage({
          syntaxApi: request.ports.parse.syntaxApi,
          repoRoot: request.run.repoRoot,
        }),
        typedChecks: request.run.typedChecks,
      },
    });
  });
};

const mapCaseToFiles = (request: {
  readonly sourceCase: SourceCase;
}): readonly [AlongsideFile, ...AlongsideFile[]] => [
  { fileName: request.sourceCase.fileName, source: request.sourceCase.source },
  ...(request.sourceCase.alongside ?? []),
];

const createCaseConventions = (request: {
  readonly sourceCase: SourceCase;
}): MapBindingsToConventions =>
  createConventionsByReaders({
    layers: request.sourceCase.layers ?? [],
    uncheckedFiles: [],
    generated: [],
    fixtures: [{ folders: ["."], names: USUAL_FIXTURE_FOLDERS }],
    readVendoredChanges: () => VENDORED_CHANGES_WITHOUT_BASE,
  });

const createCaseVerdicts = (request: {
  readonly ports: WalkerPorts;
  readonly bindings: readonly CheckBinding[];
  readonly sourceCase: SourceCase;
}): Promise<RunnerOutcome<readonly CheckCaseVerdict[]>> => {
  const caseFiles = mapCaseToFiles(request);
  const names: ReadonlySet<string> = new Set(caseFiles.map(({ fileName }) => fileName));
  const repository: WalkerRepository = {
    files: caseFiles.map(({ fileName }) => fileName),
    readPresence: ({ file }) => (names.has(file) ? "present" : "absent"),
    disk: textsDisk({
      root: CASE_ROOT,
      texts: Object.fromEntries(caseFiles.map(({ fileName, source }) => [fileName, source])),
    }),
    testFiles: DEFAULT_TEST_FILES,
    readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
  };
  return preparePieces({
    ports: request.ports,
    bindings: request.bindings,
    repository,
    mapBindingsToConventions: createCaseConventions(request),
  }).then((prepared) => {
    if (prepared.outcome === "failed") return prepared;
    const files = caseFiles.map(({ fileName, source }): WalkerFile => ({
      file: fileName,
      readText: () => ({ outcome: "ok", value: source }),
    }));
    const report = mapPreparedToReport({
      ports: request.ports,
      prepared: prepared.value,
      bindings: request.bindings,
      files,
      typed: {
        files,
        readTypeCoverage: createReadCaseCoverage({
          syntaxApi: request.ports.parse.syntaxApi,
          root: CASE_ROOT,
          caseFiles,
        }),
        typedChecks: undefined,
      },
    });
    if (report.outcome === "failed") return report;
    return {
      outcome: "ok",
      value: request.bindings.map(({ address }) => ({
        check: address,
        caseName: request.sourceCase.name,
        flaggedLines: [
          ...new Set(
            report.value.hits
              .filter(
                ({ check, file }) => check === address && file === request.sourceCase.fileName,
              )
              .map(({ anchor }) => anchor.line),
          ),
        ],
      })),
    };
  });
};

const conformCases = (request: {
  readonly ports: WalkerPorts;
  readonly bindings: readonly CheckBinding[];
  readonly cases: readonly SourceCase[];
}): Promise<RunnerOutcome<readonly CheckCaseVerdict[]>> =>
  request.cases.reduce<Promise<RunnerOutcome<readonly CheckCaseVerdict[]>>>(
    (pending, sourceCase) =>
      pending.then((collected) =>
        collected.outcome === "failed"
          ? collected
          : createCaseVerdicts({
              ports: request.ports,
              bindings: request.bindings,
              sourceCase,
            }).then((next) => gatheredOutcomes({ outcomes: [collected, next] })),
      ),
    Promise.resolve({ outcome: "ok", value: [] }),
  );

export const createWalkerRunner = (
  ports: WalkerPorts,
): NamedChecksRunner<NamedWalkerRunRequest> => ({
  run: async (request) => {
    const walked = await runOverRepository({ ports, run: request });
    if (walked.outcome === "failed") return mapFailureToFailures(walked);
    return {
      outcome: "ok",
      value: {
        ...walked.value,
        projection: "none",
        slices: [],
        misnamedRuleIds: [],
        unprojectedFolders: [],
      },
    };
  },
  conform: (request) =>
    conformCases({ ports, bindings: request.bindings, cases: request.cases }).then(
      mapFailureToFailures,
    ),
  project: () => Promise.resolve({ outcome: "ok", value: [] }),
});
