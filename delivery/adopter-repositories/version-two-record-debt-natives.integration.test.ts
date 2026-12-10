import { assert, describe, expect, it, onTestFinished } from "vitest";

import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import type { Result } from "../../src/domain/result.ts";
import { everyOk } from "../../src/domain/settings/every-ok.ts";
import { absolutePathSchema } from "../../src/infrastructure/content-files/absolute-path.ts";
import { createDefaultFileTextPort } from "../../src/infrastructure/node/file-system/file-text-port.ts";
import { createDefaultPathPort } from "../../src/infrastructure/node/path-port.ts";
import { createDefaultCommandRunPort } from "../install-proof/command-run-port.ts";
import type { StepRun } from "../install-proof/install-proof-plan.ts";
import { createDefaultScratchFilesPort } from "../install-proof/install-proof-ports.ts";

const INSTALL_ROOT = absolutePathSchema.parse(
  createDefaultPathPort({}).join({ segments: [`${import.meta.dirname}/..`, ".."] }),
);

const TOOL_COMMAND_FILE = `${INSTALL_ROOT}/src/hone.ts`;

const EACH_STEP_IS_A_PROCESS_MILLISECONDS = 120_000;

const fileText = createDefaultFileTextPort({});

const scratch = createDefaultScratchFilesPort();

const commands = createDefaultCommandRunPort();

const CONFIG = `{
  "version": 2,
  "ruleSets": {},
  "checks": {
    "authored-class-or-this#class-keyword": "eslint",
    "authored-class-or-this#static-members-only": "not-adopted",
    "claimed-type#cast-to-any": "not-adopted",
    "claimed-type#unlisted-cast-site": "walker",
    "claimed-type#non-null-assertions": "not-adopted"
  },
  "exclude": []
}
`;

const RECORDS_PROJECTED_TEXT =
  "hone.eslint.mjs written\nhone.eslint.checks.mjs unchanged\nhone.eslint.d.mts unchanged\nhone.eslint.checks.d.mts unchanged\n";

const NOTHING_PROJECTED_TEXT =
  "hone.eslint.mjs unchanged\nhone.eslint.checks.mjs unchanged\nhone.eslint.d.mts unchanged\nhone.eslint.checks.d.mts unchanged\n";

const ESLINT_CONFIG = `import hone from "./hone.eslint.mjs";
export default [...hone];
`;

const ESLINT_CONFIG_WITH_OVERRIDE = `import hone from "./hone.eslint.mjs";
export default [...hone, { files: ["src/legacy-*.ts"], rules: { "hone/authored-class-or-this#class-keyword": "warn" } }];
`;

const CLEAN_LEGACY_SOURCE = "export const clean = 1;\n";

const CLASS_LEGACY_SOURCE = "export class Legacy {}\n";

const FIXED_CLASS_LEGACY_SOURCE = "export const legacy = 1;\n";

const CLASS_SOURCE = "export class Kept {}\n";

const INLINE_DISABLE_SOURCE =
  "// eslint-disable-next-line hone/authored-class-or-this#class-keyword\nexport const inherited = 1;\n";

const TYPE_DIRECTIVE_SOURCE = '// @ts-expect-error\nexport const wrong: number = "a";\n';

const FIXED_CLASS_SOURCE = "export const kept = 1;\n";

const FIXED_DISABLE_SOURCE = "export const inherited = 1;\n";

const FIXED_DIRECTIVE_SOURCE = "export const wrong = 1;\n";

const GIT_IDENTITY = [
  "-c",
  "user.name=adopter",
  "-c",
  "user.email=adopter@example.test",
  "-c",
  "commit.gpgsign=false",
];

const GIT_INIT = ["init", "-q"];

const GIT_ADD = ["add", "."];

const GIT_COMMIT = ["commit", "-q", "-m", "commit"];

const DONE = { outcome: "ok", value: null } satisfies Result<null, never>;

const WRITTEN = { outcome: "ok", value: undefined } satisfies Result<void, never>;

const SUCCEEDED = { outcome: "exited", exitCode: 0 } satisfies Partial<StepRun>;

const useScratchRepository = (request: { readonly name: string }): AbsolutePath => {
  const repo = absolutePathSchema.parse(
    PATH.join({ segments: [INSTALL_ROOT, "artefacts", request.name] }),
  );
  onTestFinished(() => {
    scratch.removeTree({ path: repo });
  });
  return repo;
};

const runGit = (request: {
  readonly repo: AbsolutePath;
  readonly arguments: readonly string[];
}): StepRun =>
  commands.run({
    command: "git",
    arguments: [
      "--git-dir",
      `${request.repo}/.git`,
      "--work-tree",
      request.repo,
      ...GIT_IDENTITY,
      ...request.arguments,
    ],
    directory: request.repo,
  });

const runHone = (request: {
  readonly repo: AbsolutePath;
  readonly subcommand: string;
  readonly options: readonly string[];
}): StepRun =>
  commands.run({
    command: "node",
    arguments: [TOOL_COMMAND_FILE, request.subcommand, "--repo", request.repo, ...request.options],
    directory: request.repo,
  });

const writeIn = (request: {
  readonly repo: AbsolutePath;
  readonly file: string;
  readonly text: string;
}) => fileText.write({ path: `${request.repo}/${request.file}`, text: request.text });

const writeFiles = (request: {
  readonly repo: AbsolutePath;
  readonly files: readonly { readonly file: string; readonly text: string }[];
}) =>
  everyOk({
    entries: request.files,
    resolve: (file) => writeIn({ repo: request.repo, ...file }),
  });

const exited = (exitCode: number, output: string): StepRun => ({
  outcome: "exited",
  exitCode,
  output,
});

const AT_HEAD = ["--base-revision", "HEAD"];

const FORFEITURE_ELSEWHERE = ["--forfeiture", "elsewhere"];

const PATH = createDefaultPathPort({});

const NOT_ADOPTED =
  "not-adopted (3)\nauthored-class-or-this#static-members-only\nclaimed-type#cast-to-any\nclaimed-type#non-null-assertions\neditions (1)\nclaimed-type#unlisted-cast-site walker edition 1 of 2\n";

const INHERITED_REPORT = expect.stringMatching(
  /^not-adopted \(3\)\nauthored-class-or-this#static-members-only\nclaimed-type#cast-to-any\nclaimed-type#non-null-assertions\neditions \(1\)\nclaimed-type#unlisted-cast-site walker edition 1 of 2\nfindings \(2\)\nauthored-class-or-this#class-keyword eslint src\/kept\.ts:1:7 export class Kept \{\} symptom: authored-class-or-this \(.+\/symptoms\/authored-class-or-this\.md\) may indicate: no-hidden-effects, one-reason-per-module, declared-not-asserted correct uses: authorised-location \(a class an outside library requires, such as an adapter extending its base class\) in that adapter\nauthored-class-or-this#class-keyword eslint src\/legacy-class\.ts:1:7 export class Legacy \{\} symptom: authored-class-or-this \(.+\/symptoms\/authored-class-or-this\.md\) may indicate: no-hidden-effects, one-reason-per-module, declared-not-asserted correct uses: authorised-location \(a class an outside library requires, such as an adapter extending its base class\) in that adapter\nunrecorded \(4\)\nauthored-class-or-this#class-keyword eslint config-override src\/legacy-class\.ts\nauthored-class-or-this#class-keyword eslint config-override src\/legacy-clean\.ts\nauthored-class-or-this#class-keyword eslint inline-disable src\/disabled\.ts:1 \/\/ eslint-disable-next-line hone\/authored-class-or-this#class-keyword\nclaimed-type#unlisted-cast-site walker inline-disable src\/directive\.ts:1 \/\/ @ts-expect-error\nassessment \(1\)\nforfeiture elsewhere: 0 debt records not checked for forfeiture in this run\nsymptoms \(1\)\nauthored-class-or-this: .+ Read .+\/symptoms\/authored-class-or-this\.md\nfindings for authored-class-or-this#class-keyword: 2\nverdict: fail \(partial assessment\)\n$/,
);

const OVERRIDE_DETAIL =
  "an override in the ESLint configuration turns the check down for this file, which no record can hold; where debt holds the check the projection already turns it off, so remove the override or narrow it to the files that need it";

const INHERITED_FILES = [
  { file: "hone.config.json", text: CONFIG },
  { file: "eslint.config.mjs", text: ESLINT_CONFIG_WITH_OVERRIDE },
  { file: "src/kept.ts", text: CLASS_SOURCE },
  { file: "src/disabled.ts", text: INLINE_DISABLE_SOURCE },
  { file: "src/directive.ts", text: TYPE_DIRECTIVE_SOURCE },
  { file: "src/legacy-clean.ts", text: CLEAN_LEGACY_SOURCE },
  { file: "src/legacy-class.ts", text: CLASS_LEGACY_SOURCE },
];

const PAID_FILES = [
  { file: "src/kept.ts", text: FIXED_CLASS_SOURCE },
  { file: "src/disabled.ts", text: FIXED_DISABLE_SOURCE },
  { file: "src/directive.ts", text: FIXED_DIRECTIVE_SOURCE },
  { file: "src/legacy-class.ts", text: FIXED_CLASS_LEGACY_SOURCE },
];

const recordedText = (request: {
  readonly projectCommand: string;
}): string => `claimed-type#unlisted-cast-site recorded src/directive.ts
authored-class-or-this#class-keyword recorded src/disabled.ts
authored-class-or-this#class-keyword recorded src/kept.ts
authored-class-or-this#class-keyword recorded src/legacy-class.ts
authored-class-or-this#class-keyword unrecordable src/legacy-class.ts: ${OVERRIDE_DETAIL}
authored-class-or-this#class-keyword unrecordable src/legacy-clean.ts: ${OVERRIDE_DETAIL}
run ${request.projectCommand} to put the recorded debt into effect
`;

const ADOPTED_TEXT = `${NOT_ADOPTED}answered (2)
authored-class-or-this#class-keyword eslint src/kept.ts:1:7 export class Kept {} answered by debt
authored-class-or-this#class-keyword eslint src/legacy-class.ts:1:7 export class Legacy {} answered by debt
held (2)
authored-class-or-this#class-keyword eslint inline-disable src/disabled.ts:1 // eslint-disable-next-line hone/authored-class-or-this#class-keyword held by debt
claimed-type#unlisted-cast-site walker inline-disable src/directive.ts:1 // @ts-expect-error held by debt
verdict: pass
`;

const stale = (request: {
  readonly pruneCommand: string;
  readonly check: string;
  readonly file: string;
}): string =>
  `${request.check} debt ${request.file}; nothing it holds is found: run ${request.pruneCommand} to remove it\n`;

const paidText = (request: { readonly pruneCommand: string }): string =>
  `${NOT_ADOPTED}stale (4)
${stale({ pruneCommand: request.pruneCommand, check: "authored-class-or-this#class-keyword", file: "src/disabled.ts" })}${stale({ pruneCommand: request.pruneCommand, check: "authored-class-or-this#class-keyword", file: "src/kept.ts" })}${stale({ pruneCommand: request.pruneCommand, check: "authored-class-or-this#class-keyword", file: "src/legacy-class.ts" })}${stale({ pruneCommand: request.pruneCommand, check: "claimed-type#unlisted-cast-site", file: "src/directive.ts" })}assessment (1)
forfeiture elsewhere: 4 debt records not checked for forfeiture in this run
verdict: fail (partial assessment)
`;

const PRUNED_TEXT = `authored-class-or-this#class-keyword removed src/disabled.ts: stale
authored-class-or-this#class-keyword removed src/kept.ts: stale
authored-class-or-this#class-keyword removed src/legacy-class.ts: stale
claimed-type#unlisted-cast-site removed src/directive.ts: stale
`;

describe("hone record-debt over a repository that inherits a finding, an inline disable and a TypeScript directive, run as the real tool command", () => {
  it(
    "goes red, records the debt each needs, and goes green with a base revision once projected; paying it makes the debt prunable",
    () => {
      const repo = useScratchRepository({ name: "native-debt-inherited" });
      assert.include(scratch.removeTree({ path: repo }), DONE, `clear ${repo}`);
      assert.include(scratch.makeDirectory({ path: `${repo}/src` }), DONE, `create ${repo}/src`);
      const written = writeFiles({ repo, files: INHERITED_FILES });
      assert.include(written, { outcome: "ok" }, `write fixture files under ${repo}`);
      assert.include(runGit({ repo, arguments: GIT_INIT }), SUCCEEDED, `git init ${repo}`);
      assert.include(runGit({ repo, arguments: GIT_ADD }), SUCCEEDED, `stage fixture at ${repo}`);
      const baseProjection = runHone({ repo, subcommand: "project", options: [] });
      assert.include(baseProjection, SUCCEEDED, `project fixture at ${repo}`);
      assert.include(
        runGit({ repo, arguments: GIT_ADD }),
        SUCCEEDED,
        `stage projection at ${repo}`,
      );
      assert.include(runGit({ repo, arguments: GIT_COMMIT }), SUCCEEDED, `commit base at ${repo}`);

      const inherited = runHone({ repo, subcommand: "check", options: FORFEITURE_ELSEWHERE });
      const recorded = runHone({ repo, subcommand: "record-debt", options: AT_HEAD });
      const configuration = writeIn({ repo, file: "eslint.config.mjs", text: ESLINT_CONFIG });
      assert.include(configuration, WRITTEN, `write ${repo}/eslint.config.mjs`);
      const projected = runHone({ repo, subcommand: "project", options: [] });
      assert.include(
        runGit({ repo, arguments: GIT_ADD }),
        SUCCEEDED,
        `stage projection at ${repo}`,
      );
      const adopted = runHone({ repo, subcommand: "check", options: AT_HEAD });

      assert.include(runGit({ repo, arguments: GIT_ADD }), SUCCEEDED, `stage debt at ${repo}`);
      assert.include(runGit({ repo, arguments: GIT_COMMIT }), SUCCEEDED, `commit debt at ${repo}`);
      const fixed = writeFiles({ repo, files: PAID_FILES });
      assert.include(fixed, { outcome: "ok" }, `write fixes under ${repo}`);
      assert.include(runGit({ repo, arguments: GIT_ADD }), SUCCEEDED, `stage fixes at ${repo}`);
      const paid = runHone({ repo, subcommand: "check", options: FORFEITURE_ELSEWHERE });
      const pruned = runHone({ repo, subcommand: "prune-debt", options: FORFEITURE_ELSEWHERE });

      expect({ inherited, recorded, projected, adopted, paid, pruned }).toEqual({
        inherited: exited(1, INHERITED_REPORT),
        recorded: exited(
          0,
          recordedText({ projectCommand: "npm exec --no -- hone project --repo ." }),
        ),
        projected: exited(0, RECORDS_PROJECTED_TEXT),
        adopted: exited(0, ADOPTED_TEXT),
        paid: exited(
          1,
          paidText({
            pruneCommand: "npm exec --no -- hone prune-debt --repo . --forfeiture elsewhere",
          }),
        ),
        pruned: exited(0, PRUNED_TEXT),
      });
    },
    EACH_STEP_IS_A_PROCESS_MILLISECONDS,
  );
});

const ESLINT_CONFIG_IGNORING = `import hone from "./hone.eslint.mjs";
export default [...hone, { ignores: ["src/ignored.ts"] }];
`;

const SUPPRESSIONS = `{ "src/suppressed.ts": { "hone/authored-class-or-this#class-keyword": { "count": 1 } } }
`;

const HIDDEN_FILES = [
  { file: "hone.config.json", text: CONFIG },
  { file: "eslint.config.mjs", text: ESLINT_CONFIG_IGNORING },
  { file: "eslint-suppressions.json", text: SUPPRESSIONS },
  { file: "src/ignored.ts", text: CLASS_SOURCE },
  { file: "src/suppressed.ts", text: CLASS_SOURCE },
];

const HIDDEN_UNRECORDED = `authored-class-or-this#class-keyword eslint ignore src/ignored.ts
authored-class-or-this#class-keyword eslint suppression-entry src/suppressed.ts eslint-suppressions.json
`;

const HIDDEN_ANSWERED = `authored-class-or-this#class-keyword eslint src/ignored.ts:1:7 export class Kept {} answered by debt
authored-class-or-this#class-keyword eslint src/suppressed.ts:1:7 export class Kept {} answered by debt
`;

const HIDDEN_INHERITED_REPORT = expect.stringMatching(
  /^not-adopted \(3\)\nauthored-class-or-this#static-members-only\nclaimed-type#cast-to-any\nclaimed-type#non-null-assertions\neditions \(1\)\nclaimed-type#unlisted-cast-site walker edition 1 of 2\nfindings \(2\)\nauthored-class-or-this#class-keyword eslint src\/ignored\.ts:1:7 export class Kept \{\} symptom: authored-class-or-this \(.+\/symptoms\/authored-class-or-this\.md\) may indicate: no-hidden-effects, one-reason-per-module, declared-not-asserted correct uses: authorised-location \(a class an outside library requires, such as an adapter extending its base class\) in that adapter\nauthored-class-or-this#class-keyword eslint src\/suppressed\.ts:1:7 export class Kept \{\} symptom: authored-class-or-this \(.+\/symptoms\/authored-class-or-this\.md\) may indicate: no-hidden-effects, one-reason-per-module, declared-not-asserted correct uses: authorised-location \(a class an outside library requires, such as an adapter extending its base class\) in that adapter\nunrecorded \(2\)\nauthored-class-or-this#class-keyword eslint ignore src\/ignored\.ts\nauthored-class-or-this#class-keyword eslint suppression-entry src\/suppressed\.ts eslint-suppressions\.json\nassessment \(1\)\nforfeiture elsewhere: 0 debt records not checked for forfeiture in this run\nsymptoms \(1\)\nauthored-class-or-this: .+ Read .+\/symptoms\/authored-class-or-this\.md\nfindings for authored-class-or-this#class-keyword: 2\nverdict: fail \(partial assessment\)\n$/,
);

const IGNORE_DETAIL =
  "an ESLint ignore leaves the file out of the team's lint run, which no record can hold; Hone's run checked the file and recorded what it found there as debt, so what is left is the ignore: remove it, or, if the file is generated or vendored and not yours to hold to the checks, list it in exclude in hone.config.json so Hone's setting and the team's ignore agree";

const SUPPRESSION_DETAIL =
  "an entry in the suppressions file hides a finding from the team's lint run, which no record can hold; Hone's run still finds it and records it as debt, so remove the entry from the suppressions file";

const hiddenRecordedText = (request: {
  readonly projectCommand: string;
}): string => `authored-class-or-this#class-keyword recorded src/ignored.ts
authored-class-or-this#class-keyword unrecordable src/ignored.ts: ${IGNORE_DETAIL}
authored-class-or-this#class-keyword recorded src/suppressed.ts
authored-class-or-this#class-keyword unrecordable src/suppressed.ts: ${SUPPRESSION_DETAIL}
run ${request.projectCommand} to put the recorded debt into effect
`;

const STILL_HIDDEN_TEXT = `${NOT_ADOPTED}answered (2)
${HIDDEN_ANSWERED}unrecorded (2)
${HIDDEN_UNRECORDED}verdict: fail
`;

const HIDDEN_ADOPTED_TEXT = `${NOT_ADOPTED}answered (2)
${HIDDEN_ANSWERED}verdict: pass
`;

const CONFIG_EXCLUDING_SOME_IGNORED = `{
  "version": 2,
  "ruleSets": {},
  "checks": {
    "authored-class-or-this#class-keyword": "eslint",
    "authored-class-or-this#static-members-only": "not-adopted",
    "claimed-type#cast-to-any": "not-adopted",
    "claimed-type#unlisted-cast-site": "walker",
    "claimed-type#non-null-assertions": "not-adopted"
  },
  "exclude": [
    "src/ignored.ts",
    "src/vendor-a.ts"
  ]
}
`;

const ESLINT_CONFIG_IGNORING_VENDORED = `import hone from "./hone.eslint.mjs";
export default [...hone, { ignores: ["src/ignored.ts", "src/vendor-*.ts"] }];
`;

const EXCLUDED_CHECK_REPORT = expect.stringMatching(
  /^excluded \(2\)\nsrc\/ignored\.ts\nsrc\/vendor-a\.ts\nnot-adopted \(3\)\nauthored-class-or-this#static-members-only\nclaimed-type#cast-to-any\nclaimed-type#non-null-assertions\neditions \(1\)\nclaimed-type#unlisted-cast-site walker edition 1 of 2\nfindings \(1\)\nauthored-class-or-this#class-keyword eslint src\/vendor-b\.ts:1:7 export class Kept \{\} symptom: authored-class-or-this \(.+\/symptoms\/authored-class-or-this\.md\) may indicate: no-hidden-effects, one-reason-per-module, declared-not-asserted correct uses: authorised-location \(a class an outside library requires, such as an adapter extending its base class\) in that adapter\nunrecorded \(1\)\nauthored-class-or-this#class-keyword eslint ignore src\/vendor-b\.ts\nsymptoms \(1\)\nauthored-class-or-this: .+ Read .+\/symptoms\/authored-class-or-this\.md\nfindings for authored-class-or-this#class-keyword: 1\nverdict: fail\n$/,
);

const EXCLUDED_FILES = [
  { file: "hone.config.json", text: CONFIG_EXCLUDING_SOME_IGNORED },
  { file: "eslint.config.mjs", text: ESLINT_CONFIG_IGNORING_VENDORED },
  { file: "src/ignored.ts", text: CLASS_SOURCE },
  { file: "src/vendor-a.ts", text: CLASS_SOURCE },
  { file: "src/vendor-b.ts", text: CLASS_SOURCE },
];

const excludedRecordedText = (request: {
  readonly projectCommand: string;
}): string => `authored-class-or-this#class-keyword recorded src/vendor-b.ts
authored-class-or-this#class-keyword unrecordable src/vendor-b.ts: ${IGNORE_DETAIL}
run ${request.projectCommand} to put the recorded debt into effect
`;

describe("hone over a repository whose ESLint configuration ignores files that Hone's exclude lists only in part, run as the real tool command", () => {
  it(
    "prints no ignore line for an excluded file, and the line naming both routes for an ignored file that is not excluded",
    () => {
      const repo = useScratchRepository({ name: "native-debt-excluded" });
      assert.include(scratch.removeTree({ path: repo }), DONE, `clear ${repo}`);
      assert.include(scratch.makeDirectory({ path: `${repo}/src` }), DONE, `create ${repo}/src`);
      const written = writeFiles({ repo, files: EXCLUDED_FILES });
      assert.include(written, { outcome: "ok" }, `write fixture files under ${repo}`);
      assert.include(runGit({ repo, arguments: GIT_INIT }), SUCCEEDED, `git init ${repo}`);
      assert.include(runGit({ repo, arguments: GIT_ADD }), SUCCEEDED, `stage fixture at ${repo}`);
      const baseProjection = runHone({ repo, subcommand: "project", options: [] });
      assert.include(baseProjection, SUCCEEDED, `project fixture at ${repo}`);
      assert.include(
        runGit({ repo, arguments: GIT_ADD }),
        SUCCEEDED,
        `stage projection at ${repo}`,
      );
      assert.include(runGit({ repo, arguments: GIT_COMMIT }), SUCCEEDED, `commit base at ${repo}`);

      const checked = runHone({ repo, subcommand: "check", options: [] });
      const recorded = runHone({ repo, subcommand: "record-debt", options: AT_HEAD });

      expect({ checked, recorded }).toEqual({
        checked: exited(1, EXCLUDED_CHECK_REPORT),
        recorded: exited(
          0,
          excludedRecordedText({ projectCommand: "npm exec --no -- hone project --repo ." }),
        ),
      });
    },
    EACH_STEP_IS_A_PROCESS_MILLISECONDS,
  );
});

describe("hone record-debt over a repository whose ESLint configuration ignores a file and whose suppressions file hides another, run as the real tool command", () => {
  it(
    "records the findings Hone's own run finds there, and goes green once the ignore and the entry are removed",
    () => {
      const repo = useScratchRepository({ name: "native-debt-hidden" });
      assert.include(scratch.removeTree({ path: repo }), DONE, `clear ${repo}`);
      assert.include(scratch.makeDirectory({ path: `${repo}/src` }), DONE, `create ${repo}/src`);
      const written = writeFiles({ repo, files: HIDDEN_FILES });
      assert.include(written, { outcome: "ok" }, `write fixture files under ${repo}`);
      assert.include(runGit({ repo, arguments: GIT_INIT }), SUCCEEDED, `git init ${repo}`);
      assert.include(runGit({ repo, arguments: GIT_ADD }), SUCCEEDED, `stage fixture at ${repo}`);
      const baseProjection = runHone({ repo, subcommand: "project", options: [] });
      assert.include(baseProjection, SUCCEEDED, `project fixture at ${repo}`);
      assert.include(
        runGit({ repo, arguments: GIT_ADD }),
        SUCCEEDED,
        `stage projection at ${repo}`,
      );
      assert.include(runGit({ repo, arguments: GIT_COMMIT }), SUCCEEDED, `commit base at ${repo}`);

      const inherited = runHone({ repo, subcommand: "check", options: FORFEITURE_ELSEWHERE });
      const recorded = runHone({ repo, subcommand: "record-debt", options: AT_HEAD });
      const projected = runHone({ repo, subcommand: "project", options: [] });
      assert.include(
        runGit({ repo, arguments: GIT_ADD }),
        SUCCEEDED,
        `stage projection at ${repo}`,
      );
      const stillHidden = runHone({ repo, subcommand: "check", options: AT_HEAD });
      const configuration = writeIn({ repo, file: "eslint.config.mjs", text: ESLINT_CONFIG });
      assert.include(configuration, WRITTEN, `write ${repo}/eslint.config.mjs`);
      const removed = runGit({ repo, arguments: ["rm", "-q", "-f", "eslint-suppressions.json"] });
      assert.include(removed, SUCCEEDED, `remove ${repo}/eslint-suppressions.json`);
      const reprojected = runHone({ repo, subcommand: "project", options: [] });
      assert.include(
        runGit({ repo, arguments: GIT_ADD }),
        SUCCEEDED,
        `stage projection at ${repo}`,
      );
      const adopted = runHone({ repo, subcommand: "check", options: AT_HEAD });

      expect({ inherited, recorded, projected, stillHidden, reprojected, adopted }).toEqual({
        inherited: exited(1, HIDDEN_INHERITED_REPORT),
        recorded: exited(
          0,
          hiddenRecordedText({ projectCommand: "npm exec --no -- hone project --repo ." }),
        ),
        projected: exited(0, RECORDS_PROJECTED_TEXT),
        stillHidden: exited(1, STILL_HIDDEN_TEXT),
        reprojected: exited(0, NOTHING_PROJECTED_TEXT),
        adopted: exited(0, HIDDEN_ADOPTED_TEXT),
      });
    },
    EACH_STEP_IS_A_PROCESS_MILLISECONDS,
  );
});
