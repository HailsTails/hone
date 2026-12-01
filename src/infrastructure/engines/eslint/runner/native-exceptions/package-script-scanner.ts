import { z } from "zod";

import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../../../application/ports/host/path-port.ts";
import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import type { AbsolutePath } from "../../../../../domain/repository/absolute-path-types.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { ClauseAddress } from "../../../../../domain/rule-set/clause-address-types.ts";
import type { RunnerFailure } from "../../../../../domain/runner/runner-failure.ts";
import type {
  NativeException,
  UnreadableScriptForm,
} from "../../../../../domain/runner/runner-result-types.ts";
import { parsedJson } from "../../../../content-files/rule-sets/rule-set-reader.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { packageJsonSchema } from "./eslint-file-schemas.ts";

type ClauseSubject = { readonly clause: ClauseAddress };
export type CheckSubject = { readonly check: CheckAddressText };
export type RuleSubject = ClauseSubject | CheckSubject;
export type SelectedRule = { readonly ruleId: string } & ClauseSubject;
export type ScannedRule<Subject extends RuleSubject> = {
  readonly ruleId: string;
  readonly subject: Subject;
};

export type ScriptCommand = readonly string[];

export type EslintInvocation = {
  readonly options: readonly string[];
};

export type NotPlainReason =
  | { readonly kind: "after-another-command"; readonly invocation: string }
  | { readonly kind: "wrapped"; readonly wrapper: string };

export type Settlement =
  | { readonly kind: "settled" }
  | { readonly kind: "unresolved" }
  | { readonly kind: "not-plain"; readonly reason: NotPlainReason };

type SettledInvocation = EslintInvocation & {
  readonly settlement: Settlement;
  readonly command: string;
};

export type ScriptOptionException<Subject extends RuleSubject = ClauseSubject> = Omit<
  Extract<NativeException, { readonly kind: "command-line-option" }>,
  "cause" | "clause" | "check"
> &
  Subject;

type Expansion = "literal" | "shell-expanded";

type ShellToken = {
  readonly text: string;
  readonly expansion: Expansion;
  readonly written: string;
  readonly substitutions: readonly string[];
};

type ShellCommand = readonly ShellToken[];

export type OptionEffect =
  | { readonly kind: "weakens" }
  | { readonly kind: "names-config"; readonly config: string }
  | { readonly kind: "ignores-pattern"; readonly pattern: string };

export type WeakeningOption = {
  readonly option: string;
  readonly ruleIds: readonly string[];
  readonly effect: OptionEffect;
};

export type ScriptOption<Subject extends RuleSubject = ClauseSubject> = {
  readonly location: RepoPath;
  readonly effect: OptionEffect;
  readonly settlement: Settlement;
  readonly command: string;
  readonly exceptions: readonly ScriptOptionException<Subject>[];
};

export type ScriptSuppressionsLocation = {
  readonly location: RepoPath;
  readonly script: string;
};

export type UnreadableScript<Subject extends RuleSubject = ClauseSubject> = {
  readonly command: string;
  readonly form: ScriptForm;
  readonly exceptions: readonly ScriptOptionException<Subject>[];
};

export type PackageJsonScan<Subject extends RuleSubject = ClauseSubject> = {
  readonly scriptOptions: readonly ScriptOption<Subject>[];
  readonly suppressionsLocations: readonly ScriptSuppressionsLocation[];
  readonly unreadableScripts: readonly UnreadableScript<Subject>[];
};

type ScriptForm = UnreadableScriptForm | "shell-syntax";

type ScriptPiece =
  | { readonly kind: "word"; readonly token: ShellToken }
  | { readonly kind: "separator" }
  | { readonly kind: "ignored" }
  | { readonly kind: "comment"; readonly text: string }
  | { readonly kind: "unreadable"; readonly form: ScriptForm };

type ScriptReadFailure = {
  readonly kind: ScriptForm;
  readonly words: readonly ShellToken[];
};

type ReadCommand = Result<ShellCommand, ScriptReadFailure>;

type OptionArity = "takes-value" | "flag";

type OptionReach = "named-rules" | "every-clause";

type OptionJudgement = "weakens" | "by-config" | "by-ignore-pattern";

type WeakeningSpec = {
  readonly name: string;
  readonly arity: OptionArity;
  readonly reach: OptionReach;
  readonly judgement: OptionJudgement;
};

type OptionOccurrence = {
  readonly option: string;
  readonly optionValue: string;
};

type SegmentWalk =
  | { readonly position: "inside"; readonly segments: readonly string[] }
  | { readonly position: "outside" };

const WORD_PARTS =
  /(?<single>'[^']*')|(?<double>"(?:\\[\s\S]|[^"\\])*")|(?<escaped>\\(?:\r?\n|[\s\S]))|(?<bare>[^\s\\'"&;|<>$]+|\$(?!\()|<(?!<)|>)/g;

const SCRIPT_PIECES = new RegExp(
  String.raw`(?<continuation>\\\r?\n)|(?<comment>#[^\r\n]*)|(?<separator>&&|\|\||[;|]|\r?\n)|(?<space>[^\S\r\n]+)|(?<hereDocument><<)|(?<substitution>\$\()|(?<word>(?:${WORD_PARTS.source})+)|(?<invalid>[\s\S])`,
  "g",
);

type LauncherNames = { readonly names: readonly string[]; readonly packageName: string };

const ESLINT_LAUNCHERS: LauncherNames = {
  names: ["eslint", "eslint.js", "eslint.cmd", "eslint_d"],
  packageName: "eslint",
};

const SHELL_NAMES: readonly string[] = ["sh", "bash", "dash", "ksh", "zsh"];
const WINDOWS_LAUNCHER_PATH = /^[\w./:@-]+(?:\\[\w./@-]+)+$/;
const DOUBLE_QUOTED_ESCAPE = /\\([$"\x60\\])|\\\r?\n/g;
const COMMAND_SUBSTITUTION = /\$\(/;

const FORWARDED_OPTIONS_SEPARATOR = "--";

const SHELL_EXPANDED_UNQUOTED = /[*?[\]{}~$`]/;

const SHELL_EXPANDED_DOUBLE_QUOTED = /[$`]/;

const UNSETTLED_TEXT = /\.\.|[$`]|^[/~]|^[A-Za-z]:[\\/]/;

const PLAIN_RUNNER_TOKENS: readonly string[] = ["npx", "pnpm", "yarn", "npm", "bunx", "exec", "--"];

const ENVIRONMENT_SETTER = "cross-env";

const ENVIRONMENT_ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/;

const SUPPRESSIONS_LOCATION_OPTION = "--suppressions-location";

const RULE_VALUE_SEPARATORS = /[,:]/;

const SURROUNDING_QUOTES = /^(["'])(?<inner>.*)\1$/;

const WEAKENING_OPTIONS: readonly WeakeningSpec[] = [
  { name: "--rule", arity: "takes-value", reach: "named-rules", judgement: "weakens" },
  { name: "--suppress-rule", arity: "takes-value", reach: "named-rules", judgement: "weakens" },
  { name: "--suppress-all", arity: "flag", reach: "every-clause", judgement: "weakens" },
  {
    name: "--ignore-pattern",
    arity: "takes-value",
    reach: "every-clause",
    judgement: "by-ignore-pattern",
  },
  { name: "-c", arity: "takes-value", reach: "every-clause", judgement: "by-config" },
  { name: "--config", arity: "takes-value", reach: "every-clause", judgement: "by-config" },
  { name: "--no-config-lookup", arity: "flag", reach: "every-clause", judgement: "weakens" },
  { name: "--parser", arity: "takes-value", reach: "every-clause", judgement: "weakens" },
  { name: "--parser-options", arity: "takes-value", reach: "every-clause", judgement: "weakens" },
  { name: "--plugin", arity: "takes-value", reach: "every-clause", judgement: "weakens" },
];

const effectOf = (request: {
  readonly judgement: OptionJudgement;
  readonly optionValue: string;
}): OptionEffect => {
  switch (request.judgement) {
    case "weakens":
      return { kind: "weakens" };
    case "by-config":
      return { kind: "names-config", config: request.optionValue };
    case "by-ignore-pattern":
      return { kind: "ignores-pattern", pattern: request.optionValue };
  }
};

const expansionOf = (request: { readonly text: string; readonly expanding: RegExp }): Expansion =>
  request.expanding.test(request.text) ? "shell-expanded" : "literal";

type WordPart = Pick<ShellToken, "text" | "expansion" | "substitutions">;

const doubleQuotedPart = (written: string): WordPart => {
  const contents = written.slice(1, -1);
  const unescaped = contents.replace(DOUBLE_QUOTED_ESCAPE, "");
  return {
    text: contents.replace(DOUBLE_QUOTED_ESCAPE, "$1"),
    expansion: expansionOf({ text: unescaped, expanding: SHELL_EXPANDED_DOUBLE_QUOTED }),
    substitutions: COMMAND_SUBSTITUTION.test(unescaped) ? [contents] : [],
  };
};

const readWordPart = (match: RegExpMatchArray): WordPart => {
  const groups = match.groups ?? {};
  if (groups.double !== undefined) return doubleQuotedPart(groups.double);
  if (groups.single !== undefined) {
    return { text: groups.single.slice(1, -1), expansion: "literal", substitutions: [] };
  }
  if (groups.escaped !== undefined) {
    const text = groups.escaped.slice(1);
    return { text: /\r?\n/.test(text) ? "" : text, expansion: "literal", substitutions: [] };
  }
  const text = groups.bare ?? "";
  return {
    text,
    expansion: expansionOf({ text, expanding: SHELL_EXPANDED_UNQUOTED }),
    substitutions: [],
  };
};

const readWord = (written: string): ShellToken => {
  const parts = Array.from(written.matchAll(WORD_PARTS), readWordPart);
  return {
    text: parts.map((part) => part.text).join(""),
    written,
    expansion: parts.some((part) => part.expansion === "shell-expanded")
      ? "shell-expanded"
      : "literal",
    substitutions: parts.flatMap((part) => part.substitutions),
  };
};

const readPiece = (match: RegExpMatchArray): ScriptPiece => {
  const groups = match.groups ?? {};
  if (groups.comment !== undefined) return { kind: "comment", text: groups.comment.slice(1) };
  if (groups.space !== undefined || groups.continuation !== undefined) return { kind: "ignored" };
  if (groups.separator !== undefined) return { kind: "separator" };
  if (groups.hereDocument !== undefined) return { kind: "unreadable", form: "here-document" };
  if (groups.substitution !== undefined)
    return { kind: "unreadable", form: "command-substitution" };
  if (groups.word !== undefined) return { kind: "word", token: readWord(groups.word) };
  return { kind: "unreadable", form: "shell-syntax" };
};

const readPieces = (script: string): readonly ScriptPiece[] =>
  Array.from(script.matchAll(SCRIPT_PIECES), readPiece);

type ScriptCommands = {
  readonly finished: readonly ShellCommand[];
  readonly current: ShellCommand;
};

const appendPiece = (commands: ScriptCommands, piece: ScriptPiece): ScriptCommands => {
  switch (piece.kind) {
    case "ignored":
    case "comment":
      return commands;
    case "word":
      return { ...commands, current: [...commands.current, piece.token] };
    case "separator":
    case "unreadable":
      return { finished: [...commands.finished, commands.current], current: [] };
  }
};

const wordsIn = (pieces: readonly ScriptPiece[]): readonly ShellToken[] =>
  pieces.flatMap((piece) => (piece.kind === "word" ? [piece.token] : []));

const basename = (word: string): string => word.split(/[\\/]/).at(-1) ?? "";

const shellArgument = (command: ShellCommand): ShellToken | undefined => {
  const [program, option, argument] = command;
  return program !== undefined &&
    SHELL_NAMES.includes(basename(program.text)) &&
    option?.text === "-c"
    ? argument
    : undefined;
};

const readNested = (command: ShellCommand): readonly ReadCommand[] => {
  const argument = shellArgument(command);
  return argument === undefined
    ? [{ outcome: "ok", value: command }]
    : shellCommandsOf({ script: argument.text });
};

const readCommands = (pieces: readonly ScriptPiece[]): readonly ReadCommand[] => {
  const read = pieces.reduce<ScriptCommands>(appendPiece, { finished: [], current: [] });
  return [...read.finished, read.current]
    .filter((command) => command.length > 0)
    .flatMap(readNested);
};

const shellCommandsOf = (request: { readonly script: string }): readonly ReadCommand[] => {
  const pieces = readPieces(request.script);
  const commands = readCommands(pieces);
  const words = wordsIn(pieces);
  const substitutions = words.flatMap((word) => word.substitutions);
  const refused = pieces.find((piece) => piece.kind === "unreadable");
  if (refused !== undefined || substitutions.length > 0) {
    const opaqueComments =
      refused?.form === "here-document"
        ? pieces
            .slice(pieces.indexOf(refused) + 1)
            .flatMap((piece) => (piece.kind === "comment" ? [piece.text] : []))
        : [];
    return [
      {
        outcome: "failed",
        error: {
          kind: refused?.form ?? "command-substitution",
          words: [
            ...words,
            ...commands.flatMap((command) =>
              command.outcome === "ok" ? command.value : command.error.words,
            ),
            ...substitutions.flatMap((part) => wordsIn(readPieces(part))),
            ...opaqueComments.flatMap((part) => wordsIn(readPieces(part))),
          ],
        },
      },
    ];
  }
  return commands;
};

export const scriptCommandsOf = (request: {
  readonly script: string;
}): Result<readonly ScriptCommand[], { readonly kind: ScriptForm }> => {
  const commands = shellCommandsOf(request);
  const failure = commands.find((command) => command.outcome === "failed");
  if (failure !== undefined) return { outcome: "failed", error: { kind: failure.error.kind } };
  return {
    outcome: "ok",
    value: commands.flatMap((command) =>
      command.outcome === "ok" ? [command.value.map((token) => token.text)] : [],
    ),
  };
};

const matchLauncher = (request: {
  readonly word: string;
  readonly launchers: LauncherNames;
}): string | undefined => {
  const name = basename(request.word);
  return request.launchers.names.includes(name) ||
    name.startsWith(request.launchers.packageName + "@")
    ? request.word
    : undefined;
};

const eslintLauncher = ({
  text,
  written,
}: Pick<ShellToken, "text" | "written">): string | undefined =>
  matchLauncher({ word: text, launchers: ESLINT_LAUNCHERS }) ??
  (WINDOWS_LAUNCHER_PATH.test(written)
    ? matchLauncher({ word: written, launchers: ESLINT_LAUNCHERS })
    : undefined);

const optionsAfterLauncher = (request: {
  readonly words: ScriptCommand;
  readonly index: number;
}): EslintInvocation => ({
  options: request.words
    .slice(request.index + 1)
    .filter((token) => token !== FORWARDED_OPTIONS_SEPARATOR),
});

const SETTLED: Settlement = { kind: "settled" };

const UNRESOLVED: Settlement = { kind: "unresolved" };

type PrefixRole = "runner" | "setting" | "wrapper";

const prefixRoleOf = (request: {
  readonly token: ShellToken;
  readonly following: readonly ShellToken[];
}): PrefixRole => {
  if (PLAIN_RUNNER_TOKENS.includes(request.token.text)) return "runner";
  if (request.token.expansion === "literal" && ENVIRONMENT_ASSIGNMENT.test(request.token.text))
    return "setting";
  const settingsOnlyFollow = request.following.every((token) =>
    ENVIRONMENT_ASSIGNMENT.test(token.text),
  );
  return request.token.text === ENVIRONMENT_SETTER && settingsOnlyFollow ? "setting" : "wrapper";
};

const reachSettlementOf = (request: { readonly token: ShellToken }): Settlement =>
  request.token.expansion === "shell-expanded" || UNSETTLED_TEXT.test(request.token.text)
    ? UNRESOLVED
    : SETTLED;

const SHELL_PLAIN_TOKEN = /^[\w./:=@+,-]+$/;

const shellWritten = (request: { readonly token: ShellToken }): string =>
  SHELL_PLAIN_TOKEN.test(request.token.text) ? request.token.text : `'${request.token.text}'`;

const prefixSettlementOf = (request: { readonly prefix: readonly ShellToken[] }): Settlement => {
  const wrapper = request.prefix.find(
    (token, index) =>
      prefixRoleOf({ token, following: request.prefix.slice(index + 1) }) === "wrapper",
  );
  return wrapper === undefined
    ? SETTLED
    : { kind: "not-plain", reason: { kind: "wrapped", wrapper: wrapper.text } };
};

const orderSettlementOf = (request: {
  readonly index: number;
  readonly command: ShellCommand;
}): Settlement =>
  request.index === 0
    ? SETTLED
    : {
        kind: "not-plain",
        reason: {
          kind: "after-another-command",
          invocation: request.command.map((token) => shellWritten({ token })).join(" "),
        },
      };

const settlementOf = (request: {
  readonly index: number;
  readonly command: ShellCommand;
  readonly eslintIndex: number;
}): Settlement => {
  const settlements: readonly Settlement[] = [
    ...request.command.slice(request.eslintIndex + 1).map((token) => reachSettlementOf({ token })),
    prefixSettlementOf({ prefix: request.command.slice(0, request.eslintIndex) }),
    orderSettlementOf(request),
  ];
  return settlements.find((settlement) => settlement.kind !== "settled") ?? SETTLED;
};

const settledInvocationOf = (request: {
  readonly index: number;
  readonly command: ShellCommand;
}): readonly SettledInvocation[] => {
  const eslintIndex = request.command.findIndex((token) => eslintLauncher(token) !== undefined);
  const launcher = request.command[eslintIndex];
  if (launcher === undefined) return [];
  return [
    {
      ...optionsAfterLauncher({
        words: request.command.map((token) => token.text),
        index: eslintIndex,
      }),
      settlement: settlementOf({ ...request, eslintIndex }),
      command: eslintLauncher(launcher) ?? launcher.text,
    },
  ];
};

const settledInvocationsOf = (request: {
  readonly commands: readonly ReadCommand[];
}): readonly SettledInvocation[] =>
  request.commands.flatMap((command, index) =>
    command.outcome === "ok" ? settledInvocationOf({ index, command: command.value }) : [],
  );

export const eslintInvocationsInScript = (request: {
  readonly script: string;
}): readonly EslintInvocation[] =>
  settledInvocationsOf({ commands: shellCommandsOf(request) }).map(({ options }) => ({ options }));

const occurrenceFormOf = (request: {
  readonly token: string;
  readonly name: string;
  readonly arity: OptionArity;
}): "joined-value" | "separate" | "not-this-option" => {
  if (request.arity === "takes-value" && request.token.startsWith(`${request.name}=`)) {
    return "joined-value";
  }
  return request.token === request.name ? "separate" : "not-this-option";
};

const occurrenceAt = (request: {
  readonly token: string;
  readonly next: string;
  readonly name: string;
  readonly arity: OptionArity;
}): readonly OptionOccurrence[] => {
  const form = occurrenceFormOf({ token: request.token, name: request.name, arity: request.arity });
  if (form === "not-this-option") {
    return [];
  }
  if (form === "joined-value") {
    return [{ option: request.token, optionValue: request.token.slice(request.name.length + 1) }];
  }
  const optionValue = request.arity === "takes-value" ? request.next : "";
  return [
    {
      option: optionValue === "" ? request.token : `${request.token} ${optionValue}`,
      optionValue,
    },
  ];
};

const ruleIdsNamedBy = (request: {
  readonly value: string;
  readonly selectedRuleIds: readonly string[];
}): readonly string[] => {
  const named = request.value
    .split(RULE_VALUE_SEPARATORS)
    .map((part) => part.trim())
    .map((part) => SURROUNDING_QUOTES.exec(part)?.groups?.inner ?? part);
  return request.selectedRuleIds.filter((ruleId) => named.includes(ruleId));
};

const reachedRuleIds = (request: {
  readonly spec: WeakeningSpec;
  readonly optionValue: string;
  readonly selectedRuleIds: readonly string[];
}): readonly string[] =>
  request.spec.reach === "every-clause"
    ? request.selectedRuleIds
    : ruleIdsNamedBy({ value: request.optionValue, selectedRuleIds: request.selectedRuleIds });

const specWeakenings = (request: {
  readonly spec: WeakeningSpec;
  readonly token: string;
  readonly next: string;
  readonly selectedRuleIds: readonly string[];
}): readonly WeakeningOption[] =>
  occurrenceAt({
    token: request.token,
    next: request.next,
    name: request.spec.name,
    arity: request.spec.arity,
  }).map((occurrence) => ({
    option: occurrence.option,
    ruleIds: reachedRuleIds({
      spec: request.spec,
      optionValue: occurrence.optionValue,
      selectedRuleIds: request.selectedRuleIds,
    }),
    effect: effectOf({ judgement: request.spec.judgement, optionValue: occurrence.optionValue }),
  }));

const tokenWeakenings = (request: {
  readonly token: string;
  readonly next: string;
  readonly selectedRuleIds: readonly string[];
}): readonly WeakeningOption[] =>
  WEAKENING_OPTIONS.flatMap((spec) => specWeakenings({ ...request, spec }));

export const commandLineOptionsOf = (request: {
  readonly invocation: EslintInvocation;
  readonly selectedRuleIds: readonly string[];
}): readonly WeakeningOption[] =>
  request.invocation.options
    .flatMap((token, index) =>
      tokenWeakenings({
        token,
        next: request.invocation.options[index + 1] ?? "",
        selectedRuleIds: request.selectedRuleIds,
      }),
    )
    .filter((weakening) => weakening.ruleIds.length > 0);

const suppressionsLocationsAt = (request: {
  readonly token: string;
  readonly next: string;
}): readonly string[] =>
  occurrenceAt({
    token: request.token,
    next: request.next,
    name: SUPPRESSIONS_LOCATION_OPTION,
    arity: "takes-value",
  }).map((occurrence) => occurrence.optionValue);

export const suppressionsLocationValuesOf = (request: {
  readonly invocation: EslintInvocation;
}): readonly string[] =>
  request.invocation.options.flatMap((token, index) =>
    suppressionsLocationsAt({ token, next: request.invocation.options[index + 1] ?? "" }),
  );

const nextWalk = (request: {
  readonly walk: SegmentWalk;
  readonly segment: string;
}): SegmentWalk => {
  const walk = request.walk;
  if (walk.position === "outside" || request.segment === "" || request.segment === ".") {
    return walk;
  }
  if (request.segment === ".." && walk.segments.length === 0) {
    return { position: "outside" };
  }
  if (request.segment === "..") {
    return { position: "inside", segments: walk.segments.slice(0, -1) };
  }
  return { position: "inside", segments: [...walk.segments, request.segment] };
};

const walkedSegments = (request: {
  readonly baseSegments: readonly string[];
  readonly path: string;
}): SegmentWalk =>
  [...request.baseSegments, ...request.path.split("/")].reduce<SegmentWalk>(
    (walk, segment) => nextWalk({ walk, segment }),
    { position: "inside", segments: [] },
  );

export const repoPathResolved = (request: {
  readonly baseSegments: readonly string[];
  readonly path: string;
}): Result<RepoPath, { readonly kind: "not-repo-path"; readonly path: string }> => {
  const refused: Result<RepoPath, { readonly kind: "not-repo-path"; readonly path: string }> = {
    outcome: "failed",
    error: { kind: "not-repo-path", path: request.path },
  };
  if (request.path.startsWith("/")) {
    return refused;
  }
  const walk = walkedSegments(request);
  if (walk.position === "outside") {
    return refused;
  }
  const parsed = repoPathSchema.safeParse(walk.segments.join("/"));
  if (!parsed.success) {
    return refused;
  }
  return { outcome: "ok", value: parsed.data };
};

const scriptOptionOf = <Subject extends RuleSubject>(request: {
  readonly weakening: WeakeningOption;
  readonly invocation: SettledInvocation;
  readonly path: RepoPath;
  readonly script: string;
  readonly selectedRules: readonly ScannedRule<Subject>[];
}): ScriptOption<Subject> => ({
  location: request.path,
  effect: request.weakening.effect,
  settlement: request.invocation.settlement,
  command: request.invocation.command,
  exceptions: request.selectedRules
    .filter((rule) => request.weakening.ruleIds.includes(rule.ruleId))
    .map((rule): ScriptOptionException<Subject> => ({
      ...rule.subject,
      kind: "command-line-option",
      location: request.path,
      script: request.script,
      option: request.weakening.option,
    })),
});

const scriptOptionsOf = <Subject extends RuleSubject>(request: {
  readonly invocations: readonly SettledInvocation[];
  readonly path: RepoPath;
  readonly script: string;
  readonly selectedRules: readonly ScannedRule<Subject>[];
}): readonly ScriptOption<Subject>[] => {
  const selectedRuleIds = request.selectedRules.map((rule) => rule.ruleId);
  return request.invocations.flatMap((invocation) =>
    commandLineOptionsOf({ invocation, selectedRuleIds }).map((weakening) =>
      scriptOptionOf({ ...request, weakening, invocation }),
    ),
  );
};

const locatedScan = <Subject extends RuleSubject>(request: {
  readonly scan: Result<PackageJsonScan<Subject>, RunnerFailure>;
  readonly locationText: string;
  readonly baseSegments: readonly string[];
  readonly path: RepoPath;
  readonly script: string;
}): Result<PackageJsonScan<Subject>, RunnerFailure> => {
  if (request.scan.outcome === "failed") {
    return request.scan;
  }
  const location = repoPathResolved({
    baseSegments: request.baseSegments,
    path: request.locationText,
  });
  if (location.outcome === "failed") {
    return {
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: `script "${request.script}" in ${request.path} names --suppressions-location ${request.locationText}, which is not a repo path`,
      },
    };
  }
  return {
    outcome: "ok",
    value: {
      ...request.scan.value,
      suppressionsLocations: [
        ...request.scan.value.suppressionsLocations,
        { location: location.value, script: request.script },
      ],
    },
  };
};

const EMPTY_SCAN: PackageJsonScan<never> = {
  scriptOptions: [],
  suppressionsLocations: [],
  unreadableScripts: [],
};

type ScriptRequest<Subject extends RuleSubject> = {
  readonly path: RepoPath;
  readonly script: string;
  readonly scriptText: string;
  readonly selectedRules: readonly ScannedRule<Subject>[];
};

const unreadableScriptsOf = <Subject extends RuleSubject>(
  request: ScriptRequest<Subject> & { readonly failure: ScriptReadFailure },
): readonly UnreadableScript<Subject>[] => {
  const command = request.failure.words
    .map(({ text, written }) =>
      eslintLauncher({
        text: text.replace(/^[()]+|[()]+$/g, ""),
        written: written.replace(/^[()]+|[()]+$/g, ""),
      }),
    )
    .find((launcher) => launcher !== undefined);
  if (command === undefined) {
    return [];
  }
  return [
    {
      command,
      form: request.failure.kind,
      exceptions: request.selectedRules.map((rule): ScriptOptionException<Subject> => ({
        ...rule.subject,
        kind: "command-line-option",
        location: request.path,
        script: request.script,
        option: request.scriptText,
      })),
    },
  ];
};

const scriptScan = <Subject extends RuleSubject>(
  request: ScriptRequest<Subject>,
): Result<PackageJsonScan<Subject>, RunnerFailure> => {
  const commands = shellCommandsOf({ script: request.scriptText });
  const invocations = settledInvocationsOf({ commands });
  const unreadableScripts = commands.flatMap((command) =>
    command.outcome === "failed" ? unreadableScriptsOf({ ...request, failure: command.error }) : [],
  );
  const baseSegments = request.path.split("/").slice(0, -1);
  return invocations
    .flatMap((invocation) => suppressionsLocationValuesOf({ invocation }))
    .reduce<Result<PackageJsonScan<Subject>, RunnerFailure>>(
      (scan, locationText) =>
        locatedScan({
          scan,
          locationText,
          baseSegments,
          path: request.path,
          script: request.script,
        }),
      {
        outcome: "ok",
        value: {
          ...EMPTY_SCAN,
          scriptOptions: scriptOptionsOf({ ...request, invocations }),
          unreadableScripts,
        },
      },
    );
};

const mergedScriptScan = <Subject extends RuleSubject>(request: {
  readonly scan: Result<PackageJsonScan<Subject>, RunnerFailure>;
  readonly script: string;
  readonly scriptText: string;
  readonly path: RepoPath;
  readonly selectedRules: readonly ScannedRule<Subject>[];
}): Result<PackageJsonScan<Subject>, RunnerFailure> => {
  if (request.scan.outcome === "failed") {
    return request.scan;
  }
  const scanned = scriptScan({
    path: request.path,
    script: request.script,
    scriptText: request.scriptText,
    selectedRules: request.selectedRules,
  });
  if (scanned.outcome === "failed") {
    return scanned;
  }
  return {
    outcome: "ok",
    value: {
      scriptOptions: [...request.scan.value.scriptOptions, ...scanned.value.scriptOptions],
      suppressionsLocations: [
        ...request.scan.value.suppressionsLocations,
        ...scanned.value.suppressionsLocations,
      ],
      unreadableScripts: [
        ...request.scan.value.unreadableScripts,
        ...scanned.value.unreadableScripts,
      ],
    },
  };
};

export type PackageScripts = Readonly<Record<string, string>>;

export const packageScriptsOf = (request: {
  readonly path: RepoPath;
  readonly text: string;
}): Result<PackageScripts, RunnerFailure> => {
  const json = parsedJson({ text: request.text });
  if (json.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "tool-failed", detail: `${request.path}: ${json.error}` },
    };
  }
  const packageJson = packageJsonSchema.safeParse(json.value);
  if (!packageJson.success) {
    return {
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: `${request.path}: ${z.prettifyError(packageJson.error)}`,
      },
    };
  }
  return { outcome: "ok", value: packageJson.data.scripts ?? {} };
};

export type PackageScriptsReader = (request: {
  readonly packagePath: RepoPath;
}) => Result<PackageScripts, RunnerFailure>;

export const packageScriptsReaderOf =
  (request: {
    readonly fileText: FileTextPort;
    readonly path: PathPort;
    readonly repoRoot: AbsolutePath;
  }): PackageScriptsReader =>
  ({ packagePath }) => {
    const text = request.fileText.read({
      path: request.path.join({ segments: [request.repoRoot, packagePath] }),
    });
    if (text.outcome === "failed") {
      return {
        outcome: "failed",
        error: { kind: "file-unreadable", file: packagePath, detail: text.error.detail },
      };
    }
    return packageScriptsOf({ path: packagePath, text: text.value });
  };

export const scannedScriptsFor = <Subject extends RuleSubject>(request: {
  readonly path: RepoPath;
  readonly scripts: PackageScripts;
  readonly selectedRules: readonly ScannedRule<Subject>[];
}): Result<PackageJsonScan<Subject>, RunnerFailure> =>
  Object.entries(request.scripts).reduce<Result<PackageJsonScan<Subject>, RunnerFailure>>(
    (scan, [script, scriptText]) =>
      mergedScriptScan({
        scan,
        script,
        scriptText,
        path: request.path,
        selectedRules: request.selectedRules,
      }),
    { outcome: "ok", value: EMPTY_SCAN },
  );

export const scannedPackageScripts = (request: {
  readonly path: RepoPath;
  readonly scripts: PackageScripts;
  readonly selectedRules: readonly SelectedRule[];
}): Result<PackageJsonScan, RunnerFailure> =>
  scannedScriptsFor({
    ...request,
    selectedRules: request.selectedRules.map(({ ruleId, clause }) => ({
      ruleId,
      subject: { clause },
    })),
  });

export const scanPackageJson = (request: {
  readonly path: RepoPath;
  readonly text: string;
  readonly selectedRules: readonly SelectedRule[];
}): Result<PackageJsonScan, RunnerFailure> => {
  const scripts = packageScriptsOf(request);
  return scripts.outcome === "failed"
    ? scripts
    : scannedPackageScripts({
        path: request.path,
        scripts: scripts.value,
        selectedRules: request.selectedRules,
      });
};
