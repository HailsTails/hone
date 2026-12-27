import { assert, describe, expect, it, vi } from "vitest";

import type { CheckAddressText } from "../../../../../domain/language-layer/check-address-text.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { editionSchema, FIRST_EDITION } from "../../../../content-files/edition.ts";
import { repoPathSchema } from "../../../../hone-records-folder/repo-path.ts";
import { textsDisk } from "../../runner/pieces/walker-disk.ts";
import type { WalkerRepository } from "../../runner/pieces/walker-piece.ts";
import { createReadCaseCoverage } from "../../runner/toolchain/type-coverage.ts";
import { defaultTypeScriptModules } from "../../runner/toolchain/typescript-parse.ts";
import { check } from "./unread-outcome.ts";

const { default: SYNTAX_API } = await defaultTypeScriptModules.typescript();

const ADDRESS: CheckAddressText = "failure-shaped-as-success#unread-outcome";

const BINDING: CheckBinding = {
  address: ADDRESS,
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/piece",
  settingValues: {},
  edition: FIRST_EDITION,
  settings: { module: "unread-outcome.ts", types: "read" },
};

const REPOSITORY: WalkerRepository = {
  files: [],
  readPresence: vi.fn<WalkerRepository["readPresence"]>().mockReturnValue("present"),
  disk: textsDisk({ root: "/repository", texts: {} }),
  testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: ["integration"] },
  readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
};

const SAVED =
  'type Saved = { outcome: "ok" } | { outcome: "failed"; error: string };\ndeclare const save: () => Saved;\n';

const AWAITED =
  'type Saved = { outcome: "ok" } | { outcome: "failed"; error: string };\ndeclare const save: () => Promise<Saved>;\n';

const OUTCOME_LIST_EDITION = editionSchema.parse("2");

const OUTCOME_LISTS = `${AWAITED}await Promise.allSettled([save(), save()]);\nawait Promise.all([save(), save()]);\ndeclare const pending: readonly Promise<Saved>[];\nawait Promise.all(pending);`;

describe("an outcome nobody reads", () => {
  it.each([
    {
      name: "a plain call",
      source: `${SAVED}save();`,
      hits: [{ check: ADDRESS, anchor: { line: 1, column: 0 }, snippet: "save()" }],
    },
    {
      name: "an awaited call",
      source: `${AWAITED}await save();`,
      hits: [{ check: ADDRESS, anchor: { line: 1, column: 0 }, snippet: "save()" }],
    },
    {
      name: "a call nobody awaits",
      source: `${AWAITED}save();`,
      hits: [{ check: ADDRESS, anchor: { line: 1, column: 0 }, snippet: "save()" }],
    },
    {
      name: "a voided call",
      source: `${SAVED}void save();`,
      hits: [{ check: ADDRESS, anchor: { line: 1, column: 0 }, snippet: "save()" }],
    },
    {
      name: "a chained promise",
      source: `${AWAITED}save().then((saved) => saved);`,
      hits: [
        {
          check: ADDRESS,
          anchor: { line: 1, column: 0 },
          snippet: "save().then((saved) => saved)",
        },
      ],
    },
    {
      name: "both branches and both sides of a statement",
      source: `${SAVED}declare const isDue: boolean;\nisDue ? save() : (save(), isDue || save());`,
      hits: [
        { check: ADDRESS, anchor: { line: 1, column: 0 }, snippet: "save()" },
        { check: ADDRESS, anchor: { line: 1, column: 0 }, snippet: "save()" },
        { check: ADDRESS, anchor: { line: 1, column: 0 }, snippet: "save()" },
      ],
    },
    {
      name: "a call made only when something holds",
      source: `${SAVED}declare const isDue: boolean;\nisDue && save();`,
      hits: [{ check: ADDRESS, anchor: { line: 1, column: 0 }, snippet: "save()" }],
    },
    {
      name: "the fallback of a missing value",
      source: `${SAVED}declare const held: string | undefined;\nheld ?? save();`,
      hits: [{ check: ADDRESS, anchor: { line: 1, column: 0 }, snippet: "save()" }],
    },
    {
      name: "a call inside a function",
      source: `${SAVED}export const run = () => { save(); };`,
      hits: [{ check: ADDRESS, anchor: { line: 1, column: 0 }, snippet: "save()" }],
    },
    { name: "a bound outcome", source: `${SAVED}export const saved = save();`, hits: [] },
    {
      name: "an outcome the statement tests",
      source: `${SAVED}declare const stop: () => void;\nsave().outcome === "failed" && stop();`,
      hits: [],
    },
    { name: "an assignment", source: `${SAVED}let saved;\nsaved = save();`, hits: [] },
    {
      name: "a call that returns nothing",
      source: "declare const stop: () => void;\nstop();",
      hits: [],
    },
    {
      name: "a call whose one object may be absent",
      source: "declare const find: () => { id: string } | undefined;\nfind();",
      hits: [],
    },
    {
      name: "a union whose members share the same literals",
      source:
        "declare const find: () => { held: true; id: string } | { held: true; key: string };\nfind();",
      hits: [],
    },
    {
      name: "a field that is a literal in only one member",
      source:
        "declare const load: () => { error: null; id: string } | { error: { text: string } };\nload();",
      hits: [],
    },
    {
      name: "a union whose third member has no literal",
      source:
        'declare const load: () => { state: "new" } | { state: "old" } | { state: string };\nload();',
      hits: [],
    },
    {
      name: "an outcome whose members are intersections",
      source:
        'declare const load: () => ({ state: "new" } & { id: string }) | ({ state: "old" } & { id: string });\nload();',
      hits: [{ check: ADDRESS, anchor: { line: 1, column: 0 }, snippet: "load()" }],
    },
    {
      name: "a step a sync iterator's early close returns",
      source: "declare const lines: Iterator<string>;\nlines.return?.();",
      hits: [{ check: ADDRESS, anchor: { line: 1, column: 0 }, snippet: "lines.return?.()" }],
    },
    {
      name: "a member an array finds",
      source: `${SAVED}declare const waiting: Saved[];\nwaiting.find((saved) => saved.outcome === "ok");\nwaiting.at(0);`,
      hits: [],
    },
    {
      name: "a value frozen or added to in place",
      source: `${SAVED}declare const saved: Saved;\nObject.freeze(saved);\nObject.assign(saved, { id: "a" });`,
      hits: [],
    },
    {
      name: "an outcome a generic function wraps a value in",
      source:
        'type Saved<Kept> = { outcome: "ok"; kept: Kept } | { outcome: "failed" };\ndeclare const save: <Kept>(kept: Kept) => Saved<Kept>;\nsave("a");',
      hits: [{ check: ADDRESS, anchor: { line: 1, column: 0 }, snippet: 'save("a")' }],
    },
    {
      name: "a member an array finds by its type",
      source: `${SAVED}declare const waiting: Saved[];\nwaiting.find((saved): saved is Saved => saved.outcome === "ok");`,
      hits: [],
    },
    {
      name: "an outcome made through a function's own call",
      source: `${SAVED}save.call(undefined);`,
      hits: [{ check: ADDRESS, anchor: { line: 1, column: 0 }, snippet: "save.call(undefined)" }],
    },
    {
      name: "an awaited member of an array of promises",
      source: `${SAVED}declare const pending: Promise<Saved>[];\nawait pending.pop();`,
      hits: [{ check: ADDRESS, anchor: { line: 1, column: 0 }, snippet: "pending.pop()" }],
    },
    {
      name: "a step a generator's early close returns",
      source: `declare const lines: Generator<string, number>;\nlines.return(1);`,
      hits: [{ check: ADDRESS, anchor: { line: 1, column: 0 }, snippet: "lines.return(1)" }],
    },
    {
      name: "a member taken from an array",
      source: `${SAVED}declare const waiting: Saved[];\nwaiting.pop();`,
      hits: [],
    },
    {
      name: "a member taken from the team's own collection",
      source: `${SAVED}declare const waiting: { pop: () => Saved };\nwaiting.pop();`,
      hits: [{ check: ADDRESS, anchor: { line: 1, column: 0 }, snippet: "waiting.pop()" }],
    },
    {
      name: "an awaited step an async iterator's early close returns",
      source: "declare const lines: AsyncIterator<string>;\nawait lines.return?.();",
      hits: [{ check: ADDRESS, anchor: { line: 1, column: 0 }, snippet: "lines.return?.()" }],
    },
    {
      name: "a settled result, which can hold a rejection",
      source: "declare const settle: () => Promise<PromiseSettledResult<string>>;\nawait settle();",
      hits: [{ check: ADDRESS, anchor: { line: 1, column: 0 }, snippet: "settle()" }],
    },
    {
      name: "a union the team tells apart by done",
      source:
        "declare const close: () => { done: true } | { done: false; error: string };\nclose();",
      hits: [{ check: ADDRESS, anchor: { line: 1, column: 0 }, snippet: "close()" }],
    },
    {
      name: "a team's outcome wrapped in one of TypeScript's own mapped types",
      source: `${SAVED}declare const keep: () => Readonly<Saved>;\nkeep();`,
      hits: [{ check: ADDRESS, anchor: { line: 1, column: 0 }, snippet: "keep()" }],
    },
    {
      name: "an outcome whose fields are computed by Record",
      source: 'declare const save: () => Record<"ok", true> | Record<"ok", false>;\nsave();',
      hits: [{ check: ADDRESS, anchor: { line: 1, column: 0 }, snippet: "save()" }],
    },
    {
      name: "an outcome made from an outcome",
      source: `${SAVED}declare const retry: (saved: Saved) => Saved;\ndeclare const saved: Saved;\nretry(saved);`,
      hits: [{ check: ADDRESS, anchor: { line: 1, column: 0 }, snippet: "retry(saved)" }],
    },
    {
      name: "an outcome a callback makes",
      source: `${SAVED}declare const attempt: <Made>(make: () => Made) => Made;\nattempt(save);`,
      hits: [{ check: ADDRESS, anchor: { line: 1, column: 0 }, snippet: "attempt(save)" }],
    },
    {
      name: "a value the caller handed over",
      source: `${SAVED}declare const send: <Sent>(sent: Sent) => Sent;\ndeclare const saved: Saved;\nsend(saved);`,
      hits: [],
    },
    {
      name: "dropped promises of outcome arrays and tuples in edition one",
      source: OUTCOME_LISTS,
      hits: [],
    },
    {
      name: "dropped promises of outcome arrays and tuples in edition two",
      edition: OUTCOME_LIST_EDITION,
      source: OUTCOME_LISTS,
      hits: [
        {
          check: ADDRESS,
          anchor: { line: 1, column: 0 },
          snippet: "Promise.allSettled([save(), save()])",
        },
        {
          check: ADDRESS,
          anchor: { line: 1, column: 0 },
          snippet: "Promise.all([save(), save()])",
        },
        {
          check: ADDRESS,
          anchor: { line: 1, column: 0 },
          snippet: "Promise.all(pending)",
        },
      ],
    },
    {
      name: "a bound list and lists already held",
      edition: OUTCOME_LIST_EDITION,
      source: `${AWAITED}export const saved = await Promise.all([save()]);\ndeclare const waiting: Saved[][];\nwaiting.pop();\ndeclare const send: <Sent>(sent: Sent) => Sent;\nsend(saved);`,
      hits: [],
    },
    {
      name: "an array handed back and an array of new outcomes",
      edition: OUTCOME_LIST_EDITION,
      source: `${SAVED}declare const held: Saved[];\nheld.reverse();\nheld.map(() => save());`,
      hits: [
        {
          check: ADDRESS,
          anchor: { line: 1, column: 0 },
          snippet: "held.map(() => save())",
        },
      ],
    },
    {
      name: "a tuple whose individual slots have no outcome union",
      edition: OUTCOME_LIST_EDITION,
      source: 'declare const read: () => [{ state: "ok" }, { state: "failed" }];\nread();',
      hits: [],
    },
  ])("reads $name as $hits.length unread", ({ source, hits, edition = FIRST_EDITION }) => {
    const file = repoPathSchema.parse("src/orders.ts");
    const prepared = check.createPreparedCheck({
      bindings: [{ ...BINDING, edition }],
      repository: REPOSITORY,
      syntaxApi: SYNTAX_API,
    });
    assert(prepared.outcome === "ok");
    const fileCheck = prepared.value.createFileCheck({
      file,
      readText: () => ({ outcome: "ok", value: source }),
    });
    assert(fileCheck.outcome === "ok");
    assert(fileCheck.value.kind === "typed");
    const readTypeCoverage = createReadCaseCoverage({
      syntaxApi: SYNTAX_API,
      root: "/repository",
      caseFiles: [{ fileName: file, source }],
    });
    const { covered } = readTypeCoverage({ files: [file] });
    const [coverage] = covered;
    assert.isDefined(coverage);
    const typeProgram = coverage.createTypeProgram();
    assert(typeProgram.outcome === "ok");
    const { program, readTree } = typeProgram.value;
    const sourceFile = readTree({ file });
    assert(sourceFile !== undefined);

    const found = fileCheck.value.mapTypesToHits({
      program,
      sourceFile,
      createAnchor: () => ({ line: 1, column: 0 }),
    });

    expect(found).toEqual(hits);
  });

  it.each(["src/orders.js", "src/orders.d.ts", "dist/orders.ts", "src/routes.gen.ts"])(
    "skips %s, which is not the team's TypeScript source",
    (path) => {
      const prepared = check.createPreparedCheck({
        bindings: [BINDING],
        repository: REPOSITORY,
        syntaxApi: SYNTAX_API,
        generated: [{ files: ["src/routes.gen.ts"], outsideParty: "the router" }],
      });
      assert(prepared.outcome === "ok");

      const fileCheck = prepared.value.createFileCheck({
        file: repoPathSchema.parse(path),
        readText: () => assert.fail("a skipped file is read"),
      });

      expect(fileCheck).toEqual({ outcome: "ok", value: { kind: "skipped" } });
    },
  );
});
