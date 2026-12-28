# Extending Hone with your own rule set

A team rule set holds a team's own symptoms and checks in the team's repository. `hone check` runs them beside Hone's own, and records answer them the same way. Write one when your team wants a check Hone does not ship, rather than forking Hone or editing a shipped rule.

The `acme` rule set Hone's install proof runs is a working example: [delivery/install-proof/consumer-proof/team/tools/disciplines/acme](https://github.com/HailsTails/hone/tree/main/delivery/install-proof/consumer-proof/team/tools/disciplines/acme).

## Start one

1. Pick a folder, name it under `ruleSets` in `hone.config.json`, and select its checks as `<rule set>/<symptom>#<check>`.
2. Write each symptom and check as an item under the folder's `rules/`, laid out as Hone's own [rules](../rules/README.md): `<name>.md` holds the item's `# Title` and prose, and `<name>.json` beside it holds its facts. `@hailstails/hone/rule-set` types each item's facts file. A rule set written before 3.0 holds the facts in a fenced `json` block on the page; `hone upgrade` moves them into the `.json` file. A case's name must be its title in lower case with hyphens, leaving out any part in brackets. A symptom's indication may point only at a principle or rule its case owes. A recipe's `serves` lists each rule or principle it serves, and a symptom may list a recipe, and a recipe's example may answer a check's form, only where one of them is indicated by the symptom.
3. Write each check's piece under `engines/<engine>/<symptom>/<check>/`, with its examples beside it. Use ESLint for what a lint rule can see, and the walker (`@hailstails/hone/walker`) for files and names ESLint never reads. A remedy a piece reports names only the `form` it matched. Each form a piece declares under `forms` in `piece.json` takes its fix sentence once, in its check's `.json` under `fixes`, keyed by the form, and Hone refuses a fix for a form no piece reports. A form with no fix still loads, with a settings note saying where its sentence goes, and its findings show no fix. A walker piece reads each setting its check declares under `checkSettings` in `piece.json` with `readCheckSetting({ binding, name, kind })`, and a list setting declares its `kind` there (`text-list`, `pattern-list` or `located-pattern-list`). A walker piece that needs types says `"types": "read"` in its `settings` and is handed the TypeScript program that covers each file. A walker check whose findings in a file come only from that file's own text exports `createPerFileCheck`, which is handed the check's bindings, the test files and the declared conventions but no repository, and returns only `createFileCheck`; one that reads other files, the file list or types, even through its own imports or `syntaxApi.sys`, exports `createPreparedCheck` and returns `readHits` as well.
4. Test each piece against its examples with `runCheckConformance` from `@hailstails/hone/testing`, naming the rule set and its root. An empty list means the piece meets every example.

## Confine calls to a team global

Suppose Acme's payment adapter owns the global `charge`. For the check `acme/payment-outside-adapter#direct-call`, put these two files under the team's `engines/walker/payment-outside-adapter/direct-call/` folder.

**piece.json**

```json
{
  "version": 2,
  "anchor": { "kind": "file" },
  "settings": { "module": "calls.ts" },
  "checkSettings": { "extraCalls": { "kind": "text-list", "default": [] } }
}
```

**calls.ts**

```ts
import { createConfinedGlobalCallCheck } from "@hailstails/hone/walker";

export const check = createConfinedGlobalCallCheck({ name: "charge", setting: "extraCalls" });
```

With the team registered as `acme`, add these entries to `hone.config.json` to cover `refund` too.

```json
{
  "checks": { "acme/payment-outside-adapter#direct-call": "walker" },
  "checkSettings": {
    "acme/payment-outside-adapter#direct-call": { "extraCalls": ["refund"] }
  }
}
```

Run `hone check`. Direct calls to `charge()` and `refund()` are findings. An empty list keeps `charge()` confined. Repeating a name yields one finding per call. A local parameter named `charge` shadows the global, and `adapter.charge()` is a member call outside this check's scope.
