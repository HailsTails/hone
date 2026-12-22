import { assert, expect, it, vi } from "vitest";

import type { GitPort } from "../../application/ports/git-port.ts";
import type { CheckAddressText } from "../../domain/language-layer/check-address-text.ts";
import { createAbsoluteRoot } from "../../domain/repository/absolute-path.ts";
import { createCommit } from "../../domain/repository/commit.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { createRuleSetName } from "../../domain/rule-set/create-rule-set-name.ts";
import { everyOk } from "../../domain/settings/every-ok.ts";
import { createLandingDirectivesPort } from "./landing-directives.ts";
import type { LandingReaders, ReadTypeLanding } from "./protocol/landing/landing-readers.ts";

it("reads a pair's landing text through git at its landing path, and gives it file-wide where a directive there reaches the end of the file", async () => {
  const repoRoot = createAbsoluteRoot("/repo");
  assert(repoRoot.outcome === "ok");
  const commit = createCommit("1234567890abcdef1234567890abcdef12345678");
  assert(commit.outcome === "ok");
  const acme = createRuleSetName("acme");
  assert(acme.outcome === "ok");
  const files = everyOk({
    entries: ["src/order.ts", "src/old-order.ts"] as const,
    resolve: createRepoPath,
  });
  assert(files.outcome === "ok");
  const [order, oldOrder] = files.value;
  const check: CheckAddressText = "claimed-type#unlisted-cast-site";
  const textInBase = vi.fn<GitPort["textInBase"]>().mockReturnValue({
    outcome: "ok",
    value: { presence: "present-in-base", text: "// landing text\n" },
  });
  const directive = {
    kind: "inline-disable",
    check,
    file: order,
    line: 1,
    text: "// landing text",
    reach: "one-check",
    extent: "to-end-of-file",
  } as const;
  const readWalker = vi.fn<ReadTypeLanding>().mockReturnValue({
    outcome: "ok",
    value: { comments: [{ text: "// landing text", line: 1, column: 1 }], exceptions: [directive] },
  });
  const readers: LandingReaders = {
    loadWalker: vi.fn().mockResolvedValue({ outcome: "ok", value: readWalker }),
    loadEslint: vi.fn(),
  };
  const port = createLandingDirectivesPort({ git: { textInBase }, readers });
  const ruleSet = { name: acme.value };
  const pair = {
    check,
    file: directive.file,
    landingFile: oldOrder,
    ruleSet,
  };

  const landing = await port.read({
    repoRoot: repoRoot.value,
    commit: commit.value,
    pairs: [pair],
    bindings: [],
    checks: [],
  });

  expect({ landing, asked: textInBase.mock.calls, read: readWalker.mock.calls }).toEqual({
    landing: [{ check, file: "src/order.ts", ruleSet, landing: "file-wide" }],
    asked: [[{ repoRoot: "/repo", commit: commit.value, file: "src/old-order.ts" }]],
    read: [[{ file: "src/order.ts", text: "// landing text\n", bindings: [] }]],
  });
});

it("gives a pair unread where git cannot read its landing, and nothing where the file is absent there, loading no reader", async () => {
  const repoRoot = createAbsoluteRoot("/repo");
  assert(repoRoot.outcome === "ok");
  const commit = createCommit("1234567890abcdef1234567890abcdef12345678");
  assert(commit.outcome === "ok");
  const files = everyOk({
    entries: ["src/failed.ts", "src/new.ts"] as const,
    resolve: createRepoPath,
  });
  assert(files.outcome === "ok");
  const [failed, created] = files.value;
  const check: CheckAddressText = "claimed-type#unlisted-cast-site";
  const textInBase = vi
    .fn<GitPort["textInBase"]>()
    .mockReturnValueOnce({
      outcome: "failed",
      error: {
        kind: "git-failed",
        command: "git show",
        fault: { kind: "parser-text", parser: "git", text: "fatal" },
      },
    })
    .mockReturnValueOnce({ outcome: "ok", value: { presence: "absent-from-base" } });
  const loadWalker = vi.fn<LandingReaders["loadWalker"]>();
  const readers: LandingReaders = { loadWalker, loadEslint: vi.fn() };
  const port = createLandingDirectivesPort({ git: { textInBase }, readers });
  const pairs = [
    {
      check,
      file: failed,
      landingFile: failed,
      ruleSet: "hone",
    },
    {
      check,
      file: created,
      landingFile: created,
      ruleSet: "hone",
    },
  ] as const;

  const landing = await port.read({
    repoRoot: repoRoot.value,
    commit: commit.value,
    pairs,
    bindings: [],
    checks: [],
  });

  expect({ landing, loaded: loadWalker.mock.calls }).toEqual({
    landing: [{ check, file: "src/failed.ts", ruleSet: "hone", landing: "unread" }],
    loaded: [],
  });
});
