import type { FileTextPort } from "../../src/application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../src/application/ports/host/path-port.ts";
import type { ProcessPort } from "../../src/application/ports/host/process-port.ts";
import type { ParserText } from "../../src/domain/report/parser-text.ts";
import type { Result } from "../../src/domain/result.ts";
import { packageFileStemOf, TOOL_IDENTITY } from "../../src/domain/rule-set/tool-identity.ts";
import type { TarballPackerPort } from "../packaging/packing/tarball-packer-port.ts";
import { caretFitOf, caretRangeOf } from "../packaging/published-manifest/caret-range.ts";
import {
  type DependencyRanges,
  mapManifestToDependencyPins,
  mapPinsToPublishedRanges,
} from "../packaging/published-manifest/published-manifest.ts";
import type { CommandRunPort, ProofCommand } from "./command-run-port.ts";
import { mapProofFailureToText, mapProofPassToText } from "./install-proof-failure-text.ts";
import type {
  DependencyFault,
  ProofFailure,
  ProofFault,
  ProofPass,
  ProofStep,
} from "./install-proof-failure.ts";
import {
  type CommandScript,
  consumerSettingsOf,
  readInstalledVersion,
  judgedStep,
  mapOutputToPackagePages,
  minimumReleaseAgeOf,
  readPackageManagerPin,
  packagedScriptsOf,
  packagedConsumerManifest,
  type ProofAction,
  type ProofCase,
  type StepExpectation,
  type ManifestFault,
  type StepRun,
  readToolchainPins,
} from "./install-proof-plan.ts";
import type { ScratchFilesPort } from "./install-proof-ports.ts";
import type { InstallProofReadsPort } from "./install-proof-reads-port.ts";

export type InstallProofRequest = {
  readonly process: ProcessPort;
  readonly path: PathPort;
  readonly fileText: FileTextPort;
  readonly reads: InstallProofReadsPort;
  readonly scratch: ScratchFilesPort;
  readonly commands: CommandRunPort;
  readonly packer: TarballPackerPort;
  readonly moduleUrl: string;
  readonly proofCases: readonly ProofCase[];
};

type Step = () => Result<null, ProofFailure>;

type ProofContext = {
  readonly process: ProcessPort;
  readonly path: PathPort;
  readonly fileText: FileTextPort;
  readonly reads: InstallProofReadsPort;
  readonly scratch: ScratchFilesPort;
  readonly commands: CommandRunPort;
  readonly packageRoot: string;
  readonly reportPass: (pass: ProofPass) => void;
};

const SUCCEEDED: Result<null, ProofFailure> = { outcome: "ok", value: null };
const IGNORED_INSTALLS = "node_modules/\n";
const TEMPORARY_PREFIX = `${packageFileStemOf({ packageName: TOOL_IDENTITY.packageName })}-install-proof-`;
const PROOF_COMMITTER_CONFIGURATION = [
  "-c",
  "user.name=proof",
  "-c",
  "user.email=proof@invalid",
  "-c",
  "commit.gpgsign=false",
];
const PNPM_INSTALL = ["install", "--ignore-scripts", "--prefer-offline", "--no-frozen-lockfile"];
const NODE_MODULES = "node_modules";
const LINKED_INSTALL = `${NODE_MODULES}/${TOOL_IDENTITY.packageName}`;
const PNPM_RUN_SILENT = ["run", "--silent"];
const SOURCE_MODULE_SUFFIX = ".ts";
const DECLARATION_SUFFIX = ".d.ts";
const INSTALLED_TYPESCRIPT_COMPILER = "node_modules/typescript/bin/tsc";
const TYPECHECK_ONLY = ["--noEmit", "-p"];
const PLATFORM_LINE_END = "\r\n";
const PNPM_SETTINGS = ".npmrc";
const LINT_SCRIPT = "lint";
const END_OF_OPTIONS = "--";
const PACKAGE_MANIFEST = "package.json";
const PACKAGE_NAME_SEPARATOR = "/";
const inOrder = (request: { readonly steps: readonly Step[] }): Result<null, ProofFailure> =>
  request.steps.reduce<Result<null, ProofFailure>>(
    (sofar, step) => (sofar.outcome === "failed" ? sofar : step()),
    SUCCEEDED,
  );

const createStepFailure = (request: {
  readonly step: ProofStep;
  readonly fault: ProofFault;
}): { readonly outcome: "failed"; readonly error: ProofFailure } => ({
  outcome: "failed",
  error: { kind: "step-failed", ...request },
});

const stepped = <T>(request: {
  readonly step: ProofStep;
  readonly result: Result<T, ProofFault>;
}): Result<T, ProofFailure> =>
  request.result.outcome === "failed"
    ? createStepFailure({ step: request.step, fault: request.result.error })
    : request.result;

const mapFileFailureToFault = <Value>(request: {
  readonly result: Result<Value, { readonly detail: ParserText<"node"> }>;
}): Result<Value, ProofFault> =>
  request.result.outcome === "failed"
    ? { outcome: "failed", error: request.result.error.detail }
    : request.result;

const mapDetailToUnconverted = <Value>(request: {
  readonly result: Result<Value, { readonly detail: string }>;
}): Result<Value, ProofFault> =>
  request.result.outcome === "failed"
    ? { outcome: "failed", error: { kind: "unconverted", text: request.result.error.detail } }
    : request.result;

const emptied = (request: {
  readonly result: Result<unknown, ProofFailure>;
}): Result<null, ProofFailure> =>
  request.result.outcome === "failed" ? request.result : SUCCEEDED;

const succeededRun = (request: {
  readonly step: ProofStep;
  readonly run: StepRun;
}): Result<null, ProofFailure> => {
  if (request.run.outcome === "not-exited") {
    return createStepFailure({
      step: request.step,
      fault: { kind: "did-not-exit", cause: request.run.cause },
    });
  }
  return request.run.exitCode === 0
    ? SUCCEEDED
    : createStepFailure({
        step: request.step,
        fault: {
          kind: "exited-nonzero",
          exitCode: request.run.exitCode,
          output: request.run.output,
        },
      });
};

const ranCommand = (request: {
  readonly context: ProofContext;
  readonly step: ProofStep;
  readonly command: ProofCommand;
  readonly arguments: readonly string[];
  readonly directory: string;
}): Result<null, ProofFailure> =>
  succeededRun({
    step: request.step,
    run: request.context.commands.run({
      command: request.command,
      arguments: request.arguments,
      directory: request.directory,
    }),
  });

const git = (request: {
  readonly context: ProofContext;
  readonly repo: string;
  readonly consumer: string;
  readonly arguments: readonly string[];
}): Result<null, ProofFailure> =>
  ranCommand({
    context: request.context,
    step: { kind: "git", consumer: request.consumer, arguments: request.arguments },
    command: "git",
    arguments: [...PROOF_COMMITTER_CONFIGURATION, ...request.arguments],
    directory: request.repo,
  });

const commitAll = (request: {
  readonly context: ProofContext;
  readonly repo: string;
  readonly consumer: string;
  readonly message: string;
}): Result<null, ProofFailure> =>
  inOrder({
    steps: [
      () => git({ ...request, arguments: ["add", "-A"] }),
      () => git({ ...request, arguments: ["commit", "-q", "-m", request.message] }),
    ],
  });

const commandRun = (request: {
  readonly context: ProofContext;
  readonly repo: string;
  readonly script: CommandScript;
  readonly arguments: readonly string[];
}): StepRun =>
  request.context.commands.run({
    command: "pnpm",
    arguments: [
      ...PNPM_RUN_SILENT,
      packagedScriptsOf({ identity: TOOL_IDENTITY })[request.script],
      ...request.arguments,
    ],
    directory: request.repo,
  });

const judgeInstalledStep = (request: {
  readonly context: ProofContext;
  readonly repo: string;
  readonly step: ProofStep;
  readonly expectation: StepExpectation;
  readonly run: StepRun;
}): Result<null, ProofFailure> => {
  const judged = judgedStep({ expectation: request.expectation, run: request.run });
  if (judged.outcome === "failed") {
    return createStepFailure({ step: request.step, fault: judged.error });
  }
  const missingPages = (
    request.run.outcome === "exited" ? mapOutputToPackagePages({ output: request.run.output }) : []
  ).filter(
    (page) =>
      request.context.fileText.exists({
        path: request.context.path.join({ segments: [request.repo, page] }),
      }) === "absent",
  );
  if (missingPages.length > 0) {
    return createStepFailure({
      step: request.step,
      fault: { kind: "pages-missing", pages: missingPages },
    });
  }
  request.context.reportPass({
    kind: "as-expected",
    step: request.step,
    exitCode: request.expectation.exitCode,
  });
  return SUCCEEDED;
};

const installedCommand = (request: {
  readonly context: ProofContext;
  readonly repo: string;
  readonly consumer: string;
  readonly script: CommandScript;
  readonly arguments: readonly string[];
  readonly action: Extract<ProofAction, { readonly kind: CommandScript }>;
}): Result<null, ProofFailure> =>
  judgeInstalledStep({
    context: request.context,
    repo: request.repo,
    step: { kind: "command", consumer: request.consumer, script: request.script },
    expectation: request.action.expectation,
    run: commandRun(request),
  });

const withLineFeeds = (request: { readonly run: StepRun }): StepRun =>
  request.run.outcome === "exited"
    ? { ...request.run, output: request.run.output.replaceAll(PLATFORM_LINE_END, "\n") }
    : request.run;

const typeCheckedProject = (request: {
  readonly context: ProofContext;
  readonly repo: string;
  readonly consumer: string;
  readonly action: Extract<ProofAction, { readonly kind: "typecheck" }>;
}): Result<null, ProofFailure> =>
  judgeInstalledStep({
    context: request.context,
    repo: request.repo,
    step: { kind: "typecheck", consumer: request.consumer, project: request.action.project },
    expectation: request.action.expectation,
    run: withLineFeeds({
      run: request.context.commands.run({
        command: "node",
        arguments: [INSTALLED_TYPESCRIPT_COMPILER, ...TYPECHECK_ONLY, request.action.project],
        directory: request.repo,
      }),
    }),
  });

const packageLint = (request: {
  readonly context: ProofContext;
  readonly repo: string;
  readonly consumer: string;
  readonly action: Extract<ProofAction, { readonly kind: "lint" }>;
}): Result<null, ProofFailure> =>
  judgeInstalledStep({
    context: request.context,
    repo: request.repo,
    step: { kind: "lint", consumer: request.consumer, directory: request.action.directory },
    expectation: request.action.expectation,
    run: withLineFeeds({
      run: request.context.commands.run({
        command: "pnpm",
        arguments: [...PNPM_RUN_SILENT, LINT_SCRIPT],
        directory: request.context.path.join({
          segments: [request.repo, request.action.directory],
        }),
      }),
    }),
  });

const consumerScript = (request: {
  readonly context: ProofContext;
  readonly repo: string;
  readonly consumer: string;
  readonly action: Extract<ProofAction, { readonly kind: "run" }>;
}): Result<null, ProofFailure> =>
  judgeInstalledStep({
    context: request.context,
    repo: request.repo,
    step: { kind: "run-script", consumer: request.consumer, script: request.action.script },
    expectation: request.action.expectation,
    run: withLineFeeds({
      run: request.context.commands.run({
        command: "node",
        arguments: [request.action.script],
        directory: request.repo,
      }),
    }),
  });

const readExactly = (request: {
  readonly context: ProofContext;
  readonly step: ProofStep;
  readonly path: string;
  readonly text: string;
}): Result<null, ProofFailure> => {
  const read = stepped({
    step: request.step,
    result: mapFileFailureToFault({
      result: request.context.reads.readConsumerFile({ path: request.path }),
    }),
  });
  if (read.outcome === "failed") {
    return read;
  }
  if (read.value !== request.text) {
    return createStepFailure({
      step: request.step,
      fault: { kind: "reads-otherwise", expected: request.text, actual: read.value },
    });
  }
  request.context.reportPass({ kind: "reads-as-expected", step: request.step });
  return SUCCEEDED;
};

const performedAction = (request: {
  readonly context: ProofContext;
  readonly repo: string;
  readonly consumer: string;
  readonly action: ProofAction;
}): Result<null, ProofFailure> => {
  const action = request.action;
  switch (action.kind) {
    case "check":
      return installedCommand({
        ...request,
        script: "check",
        arguments: [END_OF_OPTIONS, "--base-revision", "HEAD"],
        action,
      });
    case "project":
    case "upgrade":
      return installedCommand({
        ...request,
        script: action.kind,
        arguments: [],
        action,
      });
    case "commit":
      return commitAll({
        context: request.context,
        repo: request.repo,
        consumer: request.consumer,
        message: action.message,
      });
    case "read":
      return readExactly({
        context: request.context,
        step: { kind: "read-consumer-file", consumer: request.consumer, path: action.path },
        path: request.context.path.join({ segments: [request.repo, action.path] }),
        text: action.text,
      });
    case "typecheck":
      return typeCheckedProject({
        context: request.context,
        repo: request.repo,
        consumer: request.consumer,
        action,
      });
    case "lint":
      return packageLint({
        context: request.context,
        repo: request.repo,
        consumer: request.consumer,
        action,
      });
    case "run":
      return consumerScript({
        context: request.context,
        repo: request.repo,
        consumer: request.consumer,
        action,
      });
  }
};

const writtenFile = (request: {
  readonly context: ProofContext;
  readonly step: ProofStep;
  readonly path: string;
  readonly text: string;
}): Result<null, ProofFailure> =>
  emptied({
    result: stepped({
      step: request.step,
      result: mapFileFailureToFault({
        result: request.context.fileText.write({ path: request.path, text: request.text }),
      }),
    }),
  });

type ConsumerFile = { readonly name: string; readonly text: string };

type InstallSettings = {
  readonly packageManager: string;
  readonly minimumReleaseAge: number;
  readonly dependencyRanges: DependencyRanges;
};

const consumerFiles = (request: {
  readonly devDependencies: Readonly<Record<string, string>>;
  readonly settings: InstallSettings;
  readonly proofCase: ProofCase;
}): readonly ConsumerFile[] => [
  {
    name: "package.json",
    text: packagedConsumerManifest({
      identity: TOOL_IDENTITY,
      devDependencies: request.devDependencies,
      packageManager: request.settings.packageManager,
    }),
  },
  { name: ".gitignore", text: IGNORED_INSTALLS },
  {
    name: PNPM_SETTINGS,
    text: consumerSettingsOf({
      minimumReleaseAge: request.settings.minimumReleaseAge,
      typeStripping: request.proofCase.typeStripping,
    }),
  },
];

const preparedConsumer = (request: {
  readonly context: ProofContext;
  readonly fixture: string;
  readonly repo: string;
  readonly files: readonly ConsumerFile[];
  readonly replace?: readonly string[];
}): Result<null, ProofFailure> => {
  const step: ProofStep = { kind: "prepare-consumer", repo: request.repo };
  const directories = [
    ...new Set(
      request.files.flatMap(({ name }) => {
        const at = name.lastIndexOf("/");
        return at === -1 ? [] : [name.slice(0, at)];
      }),
    ),
  ];
  return inOrder({
    steps: [
      () =>
        stepped({
          step,
          result: request.context.scratch.copyTree({
            from: request.fixture,
            to: request.repo,
            disposition: ({ name }) => (request.replace?.includes(name) ? "left-out" : "kept"),
          }),
        }),
      ...directories.map(
        (directory): Step =>
          () =>
            stepped({
              step,
              result: request.context.scratch.makeDirectory({
                path: request.context.path.join({ segments: [request.repo, directory] }),
              }),
            }),
      ),
      ...request.files.map(
        (file): Step =>
          () =>
            writtenFile({
              context: request.context,
              step,
              path: request.context.path.join({ segments: [request.repo, file.name] }),
              text: file.text,
            }),
      ),
    ],
  });
};

type ProofInputs = {
  readonly context: ProofContext;
  readonly temporaryRoot: string;
  readonly packageManifest: string;
  readonly settings: InstallSettings;
  readonly tarball: string;
};

type CaseRequest = ProofInputs & { readonly proofCase: ProofCase };

const consumerRepo = (request: CaseRequest): string =>
  request.context.path.join({ segments: [request.temporaryRoot, request.proofCase.consumer] });

const consumerFixture = (request: CaseRequest): string =>
  request.context.path.join({
    segments: [
      request.context.packageRoot,
      "delivery",
      "install-proof",
      "consumer-proof",
      request.proofCase.fixture,
    ],
  });
const packageShipsNoSource = (request: {
  readonly context: ProofContext;
  readonly consumer: string;
  readonly installedPackage: string;
}): Result<null, ProofFailure> => {
  const step: ProofStep = { kind: "ship-no-source", consumer: request.consumer };
  const listed = stepped({
    step,
    result: request.context.scratch.listTree({ path: request.installedPackage }),
  });
  if (listed.outcome === "failed") {
    return listed;
  }
  const sources = listed.value.filter(
    (entry) =>
      entry.entryKind === "file" &&
      entry.name.endsWith(SOURCE_MODULE_SUFFIX) &&
      !entry.name.endsWith(DECLARATION_SUFFIX),
  );
  const modules = listed.value.filter(
    (entry) => entry.entryKind === "file" && entry.name.endsWith(".js"),
  );
  if (sources.length > 0 || modules.length === 0) {
    return createStepFailure({
      step,
      fault: {
        kind: "shipped-files-unexpected",
        sources: sources.length,
        modules: modules.length,
        folder: request.installedPackage,
      },
    });
  }
  request.context.reportPass({ kind: "ships-no-source", consumer: request.consumer });
  return SUCCEEDED;
};

const pathFrom = (request: {
  readonly context: ProofContext;
  readonly repo: string;
  readonly path: string;
}): Result<string, ProofFault> => {
  const placed = request.context.path.relative({ from: request.repo, to: request.path });
  return placed.relation === "within-root"
    ? { outcome: "ok", value: placed.path }
    : {
        outcome: "failed",
        error: { kind: "no-shared-root", path: request.path, root: request.repo },
      };
};

const PARENT_FOLDER = "..";

const containedPathOf = (request: {
  readonly context: ProofContext;
  readonly repo: string;
  readonly path: string;
}): Result<string, ProofFault> => {
  const placed = pathFrom(request);
  return placed.outcome === "ok" &&
    placed.value !== PARENT_FOLDER &&
    !placed.value.startsWith(`${PARENT_FOLDER}/`)
    ? placed
    : {
        outcome: "failed",
        error: { kind: "outside-root", path: request.path, root: request.repo },
      };
};

const consumerDependenciesOf = (
  request: CaseRequest & { readonly repo: string },
): Result<Readonly<Record<string, string>>, ProofFailure> => {
  const pins = readToolchainPins({
    developmentManifest: request.packageManifest,
    toolchain: request.proofCase.toolchain,
  });
  if (pins.outcome === "failed") {
    return createStepFailure({
      step: { kind: "settings-in", file: PACKAGE_MANIFEST },
      fault: { kind: "manifest-invalid", fault: pins.error },
    });
  }
  const tarball = pathFrom({ context: request.context, repo: request.repo, path: request.tarball });
  return tarball.outcome === "failed"
    ? createStepFailure({
        step: { kind: "locate-tarball", consumer: request.proofCase.consumer },
        fault: tarball.error,
      })
    : {
        outcome: "ok",
        value: { ...pins.value, [TOOL_IDENTITY.packageName]: `file:${tarball.value}` },
      };
};

const installedLocationOf = (request: {
  readonly context: ProofContext;
  readonly repo: string;
  readonly consumer: string;
}): Result<string, ProofFailure> => {
  const step: ProofStep = { kind: "run-from-install", consumer: request.consumer };
  const realRepo = stepped({
    step,
    result: request.context.scratch.realPathOf({ path: request.repo }),
  });
  if (realRepo.outcome === "failed") {
    return realRepo;
  }
  const real = stepped({
    step,
    result: request.context.scratch.realPathOf({
      path: request.context.path.join({ segments: [request.repo, LINKED_INSTALL] }),
    }),
  });
  if (real.outcome === "failed") {
    return real;
  }
  const installed = containedPathOf({
    context: request.context,
    repo: realRepo.value,
    path: real.value,
  });
  if (installed.outcome === "failed") {
    return createStepFailure({ step, fault: installed.error });
  }
  request.context.reportPass({
    kind: "runs-from",
    consumer: request.consumer,
    location: installed.value,
  });
  return installed;
};

const folderAbove = (request: {
  readonly context: ProofContext;
  readonly folder: string;
  readonly levels: number;
}): string =>
  request.levels === 0
    ? request.folder
    : folderAbove({
        ...request,
        folder: request.context.path.directoryOf({ path: request.folder }),
        levels: request.levels - 1,
      });

type InstalledDependency = { readonly name: string; readonly version: string };

const installedDependencyOf = (request: {
  readonly context: ProofContext;
  readonly besideInstall: string;
  readonly name: string;
  readonly range: string;
}): Result<InstalledDependency, DependencyFault> => {
  const { name, range } = request;
  const folder = request.context.path.join({
    segments: [request.besideInstall, ...name.split(PACKAGE_NAME_SEPARATOR)],
  });
  const manifest = request.context.reads.readInstalledManifest({
    path: request.context.path.join({ segments: [folder, PACKAGE_MANIFEST] }),
  });
  if (manifest.outcome === "failed") {
    return {
      outcome: "failed",
      error: {
        kind: "dependency-not-installed",
        name,
        folder,
        cause: manifest.error.detail,
      },
    };
  }
  const version = readInstalledVersion({ manifestText: manifest.value });
  if (version.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "dependency-manifest-invalid", name, folder, fault: version.error },
    };
  }
  const caret = caretRangeOf({ range });
  if (caret.outcome === "failed") {
    return { outcome: "failed", error: { kind: "range-not-caret", name, range } };
  }
  return caretFitOf({ range: caret.value, version: version.value }) === "within"
    ? { outcome: "ok", value: { name, version: version.value } }
    : {
        outcome: "failed",
        error: { kind: "dependency-outside-range", name, version: version.value, folder, range },
      };
};

const dependenciesBesideInstall = (request: {
  readonly context: ProofContext;
  readonly repo: string;
  readonly consumer: string;
  readonly installed: string;
  readonly ranges: DependencyRanges;
}): Result<null, ProofFailure> => {
  const besideInstall = folderAbove({
    context: request.context,
    folder: request.context.path.join({ segments: [request.repo, request.installed] }),
    levels: TOOL_IDENTITY.packageName.split(PACKAGE_NAME_SEPARATOR).length,
  });
  const resolved = Object.entries(request.ranges).reduce<
    Result<readonly InstalledDependency[], DependencyFault>
  >(
    (sofar, [name, range]) => {
      if (sofar.outcome === "failed") {
        return sofar;
      }
      const installed = installedDependencyOf({
        context: request.context,
        besideInstall,
        name,
        range,
      });
      return installed.outcome === "failed"
        ? installed
        : { outcome: "ok", value: [...sofar.value, installed.value] };
    },
    { outcome: "ok", value: [] },
  );
  if (resolved.outcome === "failed") {
    return createStepFailure({
      step: { kind: "resolve-dependencies", consumer: request.consumer },
      fault: resolved.error,
    });
  }
  request.context.reportPass({
    kind: "resolves-dependencies",
    consumer: request.consumer,
    resolved: resolved.value,
  });
  return SUCCEEDED;
};

const installedConsumer = (
  request: CaseRequest & { readonly repo: string },
): Result<null, ProofFailure> => {
  const devDependencies = consumerDependenciesOf(request);
  if (devDependencies.outcome === "failed") {
    return devDependencies;
  }
  const context = request.context;
  const consumer = request.proofCase.consumer;
  return inOrder({
    steps: [
      () =>
        preparedConsumer({
          context,
          fixture: consumerFixture(request),
          repo: request.repo,
          replace: request.proofCase.setup?.replace,
          files: [
            ...consumerFiles({
              devDependencies: devDependencies.value,
              settings: request.settings,
              proofCase: request.proofCase,
            }),
            ...(request.proofCase.setup?.files ?? []),
          ],
        }),
      () =>
        ranCommand({
          context,
          step: { kind: "install-tarball", consumer },
          command: "pnpm",
          arguments: PNPM_INSTALL,
          directory: request.repo,
        }),
      () =>
        packageShipsNoSource({
          context,
          consumer,
          installedPackage: context.path.join({ segments: [request.repo, LINKED_INSTALL] }),
        }),
    ],
  });
};

const provenCase = (request: CaseRequest): Result<null, ProofFailure> => {
  const context = request.context;
  const consumer = request.proofCase.consumer;
  const repo = consumerRepo(request);
  const installed = installedConsumer({ ...request, repo });
  if (installed.outcome === "failed") {
    return installed;
  }
  const location = installedLocationOf({ context, repo, consumer });
  if (location.outcome === "failed") {
    return location;
  }
  return inOrder({
    steps: [
      () =>
        dependenciesBesideInstall({
          context,
          repo,
          consumer,
          installed: location.value,
          ranges: request.settings.dependencyRanges,
        }),
      () => git({ context, repo, consumer, arguments: ["init", "-q"] }),
      () => commitAll({ context, repo, consumer, message: "consumer" }),
      ...request.proofCase.actions.map(
        (action): Step =>
          () =>
            performedAction({ context, repo, consumer, action }),
      ),
    ],
  });
};

const provenInside = (
  request: ProofInputs & { readonly proofCases: readonly ProofCase[] },
): Result<null, ProofFailure> =>
  inOrder({
    steps: request.proofCases.map(
      (proofCase): Step =>
        () =>
          provenCase({ ...request, proofCase }),
    ),
  });

type TarballSource =
  | { readonly kind: "packed-here" }
  | { readonly kind: "given"; readonly path: string };

const TARBALL_OPTION = "--tarball";
const GIVEN_TARBALL_FOLDER = "given-tarball";
const GIVEN_TARBALL_NAME = `${packageFileStemOf({ packageName: TOOL_IDENTITY.packageName })}.tgz`;

const unrecognisedArguments = (request: {
  readonly arguments: readonly string[];
}): Result<TarballSource, ProofFailure> =>
  createStepFailure({
    step: { kind: "read-arguments", given: request.arguments },
    fault: { kind: "arguments-unrecognised", option: TARBALL_OPTION },
  });

const tarballSourceOf = (request: {
  readonly path: PathPort;
  readonly arguments: readonly string[];
}): Result<TarballSource, ProofFailure> => {
  if (request.arguments.length === 0) {
    return { outcome: "ok", value: { kind: "packed-here" } };
  }
  const [option, given, ...rest] = request.arguments;
  if (option !== TARBALL_OPTION || given === undefined || rest.length > 0) {
    return unrecognisedArguments(request);
  }
  const resolved = request.path.resolve({ path: given });
  return resolved.outcome === "failed"
    ? createStepFailure({
        step: { kind: "resolve-tarball", given },
        fault: { kind: "working-directory-unusable" },
      })
    : { outcome: "ok", value: { kind: "given", path: resolved.value } };
};

const copiedTarball = (request: {
  readonly context: ProofContext;
  readonly given: string;
  readonly temporaryRoot: string;
}): Result<string, ProofFailure> => {
  const copy = request.context.path.join({
    segments: [request.temporaryRoot, GIVEN_TARBALL_FOLDER, GIVEN_TARBALL_NAME],
  });
  const copied = stepped({
    step: { kind: "copy-tarball", given: request.given },
    result: request.context.scratch.copyTree({
      from: request.given,
      to: copy,
      disposition: () => "kept",
    }),
  });
  return copied.outcome === "failed" ? copied : { outcome: "ok", value: copy };
};

const tarballToProve = (request: {
  readonly context: ProofContext;
  readonly packer: TarballPackerPort;
  readonly source: TarballSource;
  readonly temporaryRoot: string;
}): Promise<Result<string, ProofFailure>> =>
  request.source.kind === "given"
    ? Promise.resolve(
        copiedTarball({
          context: request.context,
          given: request.source.path,
          temporaryRoot: request.temporaryRoot,
        }),
      )
    : request.packer
        .pack({ packageRoot: request.context.packageRoot, workRoot: request.temporaryRoot })
        .then((packed): Result<string, ProofFailure> =>
          packed.outcome === "failed"
            ? {
                outcome: "failed",
                error: { kind: "pack-failed", failure: packed.error },
              }
            : packed,
        );

const provenWithTarball = async (request: {
  readonly context: ProofContext;
  readonly packer: TarballPackerPort;
  readonly source: TarballSource;
  readonly temporaryRoot: string;
  readonly packageManifest: string;
  readonly settings: InstallSettings;
  readonly proofCases: readonly ProofCase[];
}): Promise<Result<null, ProofFailure>> => {
  const tarball = await tarballToProve(request);
  return tarball.outcome === "failed"
    ? tarball
    : provenInside({ ...request, tarball: tarball.value });
};

const provenWithin = async (request: {
  readonly context: ProofContext;
  readonly packer: TarballPackerPort;
  readonly source: TarballSource;
  readonly packageManifest: string;
  readonly settings: InstallSettings;
  readonly proofCases: readonly ProofCase[];
}): Promise<Result<null, ProofFailure>> => {
  const temporaryRoot = stepped({
    step: { kind: "create-temporary-root" },
    result: request.context.scratch.createTemporaryDirectory({ prefix: TEMPORARY_PREFIX }),
  });
  if (temporaryRoot.outcome === "failed") {
    return temporaryRoot;
  }
  const proven = await provenWithTarball({ ...request, temporaryRoot: temporaryRoot.value });
  const removed = stepped({
    step: { kind: "remove-temporary-root" },
    result: request.context.scratch.removeTree({ path: temporaryRoot.value }),
  });
  return proven.outcome === "failed" ? proven : removed;
};
const FOLDERS_BETWEEN_PACKAGE_ROOT_AND_SCRIPT = 2;

const packageRootOf = (request: {
  readonly path: PathPort;
  readonly moduleUrl: string;
}): Result<string, ProofFailure> => {
  const entryPath = stepped({
    step: { kind: "locate-package-root" },
    result: mapDetailToUnconverted({
      result: request.path.fromFileUrl({ url: request.moduleUrl }),
    }),
  });
  if (entryPath.outcome === "failed") {
    return entryPath;
  }
  return {
    outcome: "ok",
    value: Array.from({ length: FOLDERS_BETWEEN_PACKAGE_ROOT_AND_SCRIPT + 1 }).reduce<string>(
      (path) => request.path.directoryOf({ path }),
      entryPath.value,
    ),
  };
};

const PACKAGE_INSTALL_SETTINGS = "pnpm-workspace.yaml";

const readPackageManifest = (request: {
  readonly context: ProofContext;
}): Result<string, ProofFailure> =>
  stepped({
    step: { kind: "read-file", file: PACKAGE_MANIFEST },
    result: mapFileFailureToFault({
      result: request.context.reads.readPackageManifest({
        path: request.context.path.join({
          segments: [request.context.packageRoot, PACKAGE_MANIFEST],
        }),
      }),
    }),
  });

const readInstallSettings = (request: {
  readonly context: ProofContext;
}): Result<string, ProofFailure> =>
  stepped({
    step: { kind: "read-file", file: PACKAGE_INSTALL_SETTINGS },
    result: mapFileFailureToFault({
      result: request.context.reads.readInstallSettings({
        path: request.context.path.join({
          segments: [request.context.packageRoot, PACKAGE_INSTALL_SETTINGS],
        }),
      }),
    }),
  });

const manifestStepped = <T>(request: {
  readonly file: string;
  readonly result: Result<T, ManifestFault>;
}): Result<T, ProofFailure> =>
  request.result.outcome === "failed"
    ? createStepFailure({
        step: { kind: "settings-in", file: request.file },
        fault: { kind: "manifest-invalid", fault: request.result.error },
      })
    : request.result;

const installSettingsOf = (request: {
  readonly context: ProofContext;
  readonly packageManifest: string;
}): Result<InstallSettings, ProofFailure> => {
  const packageManager = manifestStepped({
    file: PACKAGE_MANIFEST,
    result: readPackageManagerPin({ developmentManifest: request.packageManifest }),
  });
  if (packageManager.outcome === "failed") {
    return packageManager;
  }
  const workspaceSettings = readInstallSettings({ context: request.context });
  if (workspaceSettings.outcome === "failed") {
    return workspaceSettings;
  }
  const minimumReleaseAge = manifestStepped({
    file: PACKAGE_INSTALL_SETTINGS,
    result: minimumReleaseAgeOf({ workspaceSettings: workspaceSettings.value }),
  });
  if (minimumReleaseAge.outcome === "failed") {
    return minimumReleaseAge;
  }
  const dependencyPins = stepped({
    step: { kind: "settings-in", file: PACKAGE_MANIFEST },
    result: mapDetailToUnconverted({
      result: mapManifestToDependencyPins({ developmentManifest: request.packageManifest }),
    }),
  });
  return dependencyPins.outcome === "failed"
    ? dependencyPins
    : {
        outcome: "ok",
        value: {
          packageManager: packageManager.value,
          minimumReleaseAge: minimumReleaseAge.value,
          dependencyRanges: mapPinsToPublishedRanges({ pins: dependencyPins.value }),
        },
      };
};

const proof = (request: {
  readonly context: ProofContext;
  readonly packer: TarballPackerPort;
  readonly source: TarballSource;
  readonly proofCases: readonly ProofCase[];
}): Promise<Result<null, ProofFailure>> => {
  const packageManifest = readPackageManifest({ context: request.context });
  if (packageManifest.outcome === "failed") {
    return Promise.resolve(packageManifest);
  }
  const settings = installSettingsOf({
    context: request.context,
    packageManifest: packageManifest.value,
  });
  if (settings.outcome === "failed") {
    return Promise.resolve(settings);
  }
  return provenWithin({
    context: request.context,
    packer: request.packer,
    source: request.source,
    packageManifest: packageManifest.value,
    settings: settings.value,
    proofCases: request.proofCases,
  });
};
export const proveInstall = (
  request: InstallProofRequest & { readonly reportPass: (pass: ProofPass) => void },
): Promise<Result<null, ProofFailure>> => {
  const packageRoot = packageRootOf({ path: request.path, moduleUrl: request.moduleUrl });
  if (packageRoot.outcome === "failed") {
    return Promise.resolve(packageRoot);
  }
  const source = tarballSourceOf({ path: request.path, arguments: request.process.arguments });
  if (source.outcome === "failed") {
    return Promise.resolve(source);
  }
  return proof({
    packer: request.packer,
    source: source.value,
    context: {
      process: request.process,
      path: request.path,
      fileText: request.fileText,
      reads: request.reads,
      scratch: request.scratch,
      commands: request.commands,
      packageRoot: packageRoot.value,
      reportPass: request.reportPass,
    },
    proofCases: request.proofCases,
  });
};

export const runInstallProof = async (request: InstallProofRequest): Promise<void> => {
  const outcome = await proveInstall({
    ...request,
    reportPass: (pass) => request.process.writeOut({ text: `${mapProofPassToText({ pass })}\n` }),
  });
  request.process.writeOut({ text: `${mapProofFailureToText({ outcome })}\n` });
  request.process.exitWith({ code: outcome.outcome === "failed" ? 1 : 0 });
};
