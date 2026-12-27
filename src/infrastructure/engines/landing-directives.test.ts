import { assert, expect, it, vi } from "vitest";

import type { GitPort } from "../../application/ports/git-port.ts";
import type { CheckAddressText } from "../../domain/language-layer/check-address-text.ts";
import { createAbsoluteRoot } from "../../domain/repository/absolute-path.ts";
import { createCommit } from "../../domain/repository/commit.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import { createEdition } from "../../domain/rule-set/create-edition.ts";
import { createLandingDirectivesPort } from "./landing-directives.ts";
import type { LandingReaders, ReadTypeLanding } from "./protocol/landing/landing-readers.ts";

const WALKER_BINDING = {
  address: "claimed-type#unlisted-cast-site",
  ruleSet: "hone",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/walker/claimed-type/unlisted-cast-site",
  settings: { module: "piece.ts", escapingDirectives: ["@ts-nocheck"] },
  settingValues: {},
} as const;

it("reads a pair's landing text through git at its landing path, and gives it file-wide where a directive there reaches the end of the file", async () => {
  const repoRoot = createAbsoluteRoot("/repo");
  assert(repoRoot.outcome === "ok");
  const commit = createCommit("1234567890abcdef1234567890abcdef12345678");
  assert(commit.outcome === "ok");
  const order = createRepoPath("src/order.ts");
  assert(order.outcome === "ok");
  const oldOrder = createRepoPath("src/old-order.ts");
  assert(oldOrder.outcome === "ok");
  const check: CheckAddressText = "claimed-type#unlisted-cast-site";
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
  const walkerBinding = { ...WALKER_BINDING, edition: firstEdition.value };
  const textInBase = vi.fn<GitPort["textInBase"]>().mockReturnValue({
    outcome: "ok",
    value: { presence: "present-in-base", text: "// landing text\n" },
  });
  const directive = {
    kind: "inline-disable",
    check,
    file: order.value,
    line: 1,
    text: "// landing text",
    reach: "one-check",
    extent: "to-end-of-file",
  } as const;
  const readWalker = vi.fn<ReadTypeLanding>().mockReturnValue({
    outcome: "ok",
    value: { comments: [{ text: "// landing text", line: 1, column: 1 }], exceptions: [directive] },
  });
  const loadWalker = vi
    .fn<LandingReaders["loadWalker"]>()
    .mockResolvedValue({ outcome: "ok", value: readWalker });
  const port = createLandingDirectivesPort({
    git: { textInBase },
    readers: { loadWalker, loadEslint: vi.fn() },
  });

  const landing = await port.read({
    repoRoot: repoRoot.value,
    commit: commit.value,
    pairs: [{ check, file: order.value, landingFile: oldOrder.value, ruleSet: "hone" }],
    bindings: [walkerBinding],
    checks: [],
  });

  expect({
    landing,
    asked: textInBase.mock.calls,
    loaded: loadWalker.mock.calls,
    read: readWalker.mock.calls,
  }).toEqual({
    landing: [{ check, file: "src/order.ts", ruleSet: "hone", landing: "file-wide" }],
    asked: [[{ repoRoot: "/repo", commit: commit.value, file: "src/old-order.ts" }]],
    loaded: [[{ bindings: [walkerBinding] }]],
    read: [[{ file: "src/order.ts", text: "// landing text\n" }]],
  });
});

it("gives a pair unread where git cannot read its landing, and nothing where the file is absent there, loading no reader for its bindings", async () => {
  const repoRoot = createAbsoluteRoot("/repo");
  assert(repoRoot.outcome === "ok");
  const commit = createCommit("1234567890abcdef1234567890abcdef12345678");
  assert(commit.outcome === "ok");
  const failed = createRepoPath("src/failed.ts");
  assert(failed.outcome === "ok");
  const created = createRepoPath("src/new.ts");
  assert(created.outcome === "ok");
  const firstEdition = createEdition("1");
  assert(firstEdition.outcome === "ok");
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
  const port = createLandingDirectivesPort({
    git: { textInBase },
    readers: { loadWalker, loadEslint: vi.fn() },
  });
  const pairs = [
    {
      check,
      file: failed.value,
      landingFile: failed.value,
      ruleSet: "hone",
    },
    {
      check,
      file: created.value,
      landingFile: created.value,
      ruleSet: "hone",
    },
  ] as const;

  const landing = await port.read({
    repoRoot: repoRoot.value,
    commit: commit.value,
    pairs,
    bindings: [{ ...WALKER_BINDING, edition: firstEdition.value }],
    checks: [],
  });

  expect({ landing, loaded: loadWalker.mock.calls }).toEqual({
    landing: [{ check, file: "src/failed.ts", ruleSet: "hone", landing: "unread" }],
    loaded: [],
  });
});
