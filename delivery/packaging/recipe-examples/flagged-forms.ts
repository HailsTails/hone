import type { EntryKindPort } from "../../../src/application/ports/file-system/entry-kind-port.ts";
import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../src/application/ports/host/path-port.ts";
import { gatheredOutcomes } from "../../../src/domain/gathered-outcomes.ts";
import type { CheckAddressText } from "../../../src/domain/language-layer/check-address-text.ts";
import type { AbsolutePath } from "../../../src/domain/repository/absolute-path-types.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../src/domain/repository/changed-files.ts";
import type { RepoPath } from "../../../src/domain/repository/repo-path-types.ts";
import type { Result } from "../../../src/domain/result.ts";
import { mapEditionToReach } from "../../../src/domain/rule-set/edition-reach.ts";
import type { CheckBinding } from "../../../src/domain/runner/check-binding.ts";
import type { CheckHit } from "../../../src/domain/runner/check-observations.ts";
import { mapRemedyToForm } from "../../../src/domain/runner/remedy-form.ts";
import type { NamedChecksRunner } from "../../../src/infrastructure/engines/protocol/checks/checks-runner-types.ts";
import { createWalkerRunner } from "../../../src/infrastructure/engines/walker/runner/create-walker-runner.ts";
import type { TypeScriptParsePort } from "../../../src/infrastructure/engines/walker/runner/toolchain/typescript-parse.ts";
import { createDefaultEntryKindPort } from "../../../src/infrastructure/node/file-system/file-system-port.ts";
import { createDefaultModuleLoaderPort } from "../../../src/infrastructure/node/modules/module-loader-port.ts";
import { createBlockText } from "./block-text.ts";
import type { BlockFlag, ConfigFlagsPort, FlaggedFormsPort } from "./block-verdicts-port.ts";
import type { ConfigBlock, ConfigFile, PageBlock } from "./example-block.ts";

type DiskText = { readonly path: string; readonly text: string };

export type CreateBlockRunner = (request: {
  readonly texts: readonly DiskText[];
}) => Pick<NamedChecksRunner, "run">;

type FlaggedFormsSource = {
  readonly createRunner: CreateBlockRunner;
  readonly blockFile: RepoPath;
  readonly path: Pick<PathPort, "join">;
  readonly repoRoot: AbsolutePath;
};

const createBlockFileText = (request: {
  readonly fileText: FileTextPort;
  readonly texts: readonly DiskText[];
}): FileTextPort => {
  const texts = new Map(request.texts.map(({ path, text }) => [path, text]));
  return {
    ...request.fileText,
    read: (reading) => {
      const text = texts.get(reading.path);
      return text === undefined ? request.fileText.read(reading) : { outcome: "ok", value: text };
    },
  };
};

const createBlockEntryKind = (request: {
  readonly entryKind: EntryKindPort;
  readonly texts: readonly DiskText[];
}): EntryKindPort => {
  const files = new Set(request.texts.map(({ path }) => path));
  return {
    kindOf: ({ path }) => (files.has(path) ? "file" : request.entryKind.kindOf({ path })),
  };
};

const listNewestBindings = (request: {
  readonly bindings: readonly CheckBinding[];
}): readonly CheckBinding[] => {
  const candidates = request.bindings.filter(({ engine }) => engine === "walker");
  return candidates.filter(({ address, edition }) =>
    candidates
      .filter((other) => other.address === address)
      .every((other) => mapEditionToReach({ edition, introducedIn: other.edition }) === "reached"),
  );
};

const mapPageBlockToDisk = (request: {
  readonly block: PageBlock;
  readonly blockFile: RepoPath;
}): readonly ConfigFile[] =>
  request.block.kind === "typescript"
    ? [{ file: request.blockFile, text: createBlockText(request.block) }]
    : request.block.files;

const readDiskHits = async (
  request: FlaggedFormsSource & {
    readonly disk: readonly ConfigFile[];
    readonly bindings: readonly CheckBinding[];
  },
): Promise<Result<readonly CheckHit[], string>> => {
  const { createRunner, path, repoRoot, disk } = request;
  const files = disk.map(({ file }) => file);
  const runner = createRunner({
    texts: disk.map(({ file, text }) => ({
      path: path.join({ segments: [repoRoot, file] }),
      text,
    })),
  });
  const report = await runner.run({
    repoRoot,
    installRoot: repoRoot,
    files,
    trackedPaths: files,
    uncheckedPaths: [],
    bindings: listNewestBindings(request),
    answered: [],
    declaredConfigRoots: [],
    declaredConfigLookup: undefined,
    testFiles: { suffixes: ["test", "spec"], folders: [], integrationSuffixes: ["integration"] },
    layers: [],
    generated: [],
    fixtures: [],
    readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
  });
  return report.outcome === "failed"
    ? {
        outcome: "failed",
        error: report.error.map(({ kind }) => `the walker run failed: ${kind}`).join("\n"),
      }
    : { outcome: "ok", value: report.value.hits };
};

const readFlaggedForms = async (
  request: FlaggedFormsSource & {
    readonly block: PageBlock;
    readonly check: CheckAddressText;
    readonly bindings: readonly CheckBinding[];
  },
): Promise<Result<readonly string[], string>> => {
  const hits = await readDiskHits({
    ...request,
    disk: mapPageBlockToDisk(request),
    bindings: request.bindings.filter(({ address }) => address === request.check),
  });
  return hits.outcome === "failed"
    ? hits
    : {
        outcome: "ok",
        value: hits.value.flatMap(({ remedy }) =>
          remedy === undefined ? [] : [mapRemedyToForm(remedy)],
        ),
      };
};

const readConfigBlockFlags = async (
  request: FlaggedFormsSource & {
    readonly block: ConfigBlock;
    readonly bindings: readonly CheckBinding[];
  },
): Promise<Result<readonly BlockFlag[], string>> => {
  const { block } = request;
  const hits = await readDiskHits({ ...request, disk: block.files });
  return hits.outcome === "failed"
    ? hits
    : {
        outcome: "ok",
        value: [...Map.groupBy(hits.value, ({ check }) => check)].map(([check, flagged]) => ({
          block,
          check,
          lines: flagged.map(({ anchor }) => anchor.line),
        })),
      };
};

const readConfigFlags = async (
  request: FlaggedFormsSource & {
    readonly blocks: readonly ConfigBlock[];
    readonly bindings: readonly CheckBinding[];
  },
): Promise<Result<readonly BlockFlag[], string>> => {
  const flagged = await Promise.all(
    request.blocks.map((block) => readConfigBlockFlags({ ...request, block })),
  );
  return gatheredOutcomes({ outcomes: flagged });
};

export const createFlaggedFormsPort = (options: FlaggedFormsSource): FlaggedFormsPort => ({
  read: (request) => readFlaggedForms({ ...options, ...request }),
});

export const createConfigFlagsPort = (options: FlaggedFormsSource): ConfigFlagsPort => ({
  read: (request) => readConfigFlags({ ...options, ...request }),
});

export const createDefaultFlaggedFormsSource = (options: {
  readonly parse: TypeScriptParsePort;
  readonly blockFile: RepoPath;
  readonly repoRoot: AbsolutePath;
  readonly fileText: FileTextPort;
  readonly path: PathPort;
}): FlaggedFormsSource => {
  const { parse, repoRoot, fileText, path, blockFile } = options;
  return {
    createRunner: ({ texts }) =>
      createWalkerRunner({
        fileText: createBlockFileText({ texts, fileText }),
        modules: createDefaultModuleLoaderPort({}),
        path,
        parse,
        entryKind: createBlockEntryKind({ texts, entryKind: createDefaultEntryKindPort({}) }),
      }),
    path,
    repoRoot,
    blockFile,
  };
};
