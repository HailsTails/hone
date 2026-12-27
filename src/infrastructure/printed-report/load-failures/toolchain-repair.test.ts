import { describe, expect, it } from "vitest";

import type { UnavailablePeer, UnavailablePeers } from "../../../domain/runner/runner-failure.ts";
import { mapPeersToRepairs, type ToolchainRepair } from "./toolchain-repair.ts";

const ESLINT_MISSING: UnavailablePeer = {
  packageName: "eslint",
  peer: "optional",
  supported: "^9.39.5 || ^10.15.0",
  found: { state: "not-installed" },
};

const PARSER_UNLOADABLE: UnavailablePeer = {
  packageName: "@typescript-eslint/parser",
  peer: "optional",
  supported: "^8.58.0",
  found: { state: "unloadable", detail: "Unexpected token" },
};

const TYPESCRIPT_7: UnavailablePeer = {
  packageName: "typescript",
  peer: "required",
  supported: ">=4.8.4 <7.0.0",
  found: { state: "installed", version: "7.0.2" },
};

describe("mapPeersToRepairs", () => {
  it.each<{
    readonly name: string;
    readonly peers: UnavailablePeers;
    readonly expected: readonly ToolchainRepair[];
  }>([
    {
      name: "a supported version for a missing optional peer",
      peers: [ESLINT_MISSING],
      expected: [{ repair: "add-a-supported-version" }],
    },
    {
      name: "a supported version of each when several are missing or out of range",
      peers: [
        ESLINT_MISSING,
        { ...PARSER_UNLOADABLE, found: { state: "installed", version: "7.18.0" } },
      ],
      expected: [{ repair: "add-a-supported-version-of-each" }],
    },
    {
      name: "a complete install for a missing required peer, naming it",
      peers: [{ ...TYPESCRIPT_7, found: { state: "not-installed" } }],
      expected: [{ repair: "complete-the-install", packageName: "typescript" }],
    },
    {
      name: "a supported version for a required peer that is installed but out of range",
      peers: [{ ...TYPESCRIPT_7, found: { state: "installed", version: "4.7.4" } }],
      expected: [{ repair: "add-a-supported-version" }],
    },
    {
      name: "TypeScript 6 beside 7 for a repository on TypeScript 7",
      peers: [TYPESCRIPT_7],
      expected: [{ repair: "run-typescript-6-beside-7" }],
    },
    {
      name: "TypeScript 6 beside 7 alone when the parser that refused TypeScript 7 is named first",
      peers: [PARSER_UNLOADABLE, TYPESCRIPT_7],
      expected: [{ repair: "run-typescript-6-beside-7" }],
    },
    {
      name: "one reinstall when several installed peers can't be loaded",
      peers: [
        { ...ESLINT_MISSING, found: { state: "unloadable", detail: "not a file: URL" } },
        PARSER_UNLOADABLE,
      ],
      expected: [{ repair: "reinstall-the-dependencies" }],
    },
    {
      name: "a reinstall when an installed peer's package manifest is not JSON",
      peers: [
        {
          ...PARSER_UNLOADABLE,
          found: {
            state: "manifest-unparseable",
            detail: { kind: "parser-text", parser: "json", text: "Unexpected end of JSON input" },
          },
        },
      ],
      expected: [{ repair: "reinstall-the-dependencies" }],
    },
    {
      name: "a reinstall when an installed peer's package manifest names no version",
      peers: [{ ...PARSER_UNLOADABLE, found: { state: "manifest-unversioned" } }],
      expected: [{ repair: "reinstall-the-dependencies" }],
    },
    {
      name: "both repairs when one peer is missing and another can't be loaded",
      peers: [ESLINT_MISSING, PARSER_UNLOADABLE],
      expected: [{ repair: "add-a-supported-version" }, { repair: "reinstall-the-dependencies" }],
    },
  ])("asks for $name", ({ peers, expected }) => {
    const repairs = mapPeersToRepairs({ peers });

    expect(repairs).toEqual(expected);
  });
});
