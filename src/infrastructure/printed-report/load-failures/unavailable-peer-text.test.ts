import { describe, expect, it } from "vitest";

import type { UnavailablePeers } from "../../../domain/runner/runner-failure.ts";
import { mapUnavailablePeersToText } from "./unavailable-peer-text.ts";

describe("mapUnavailablePeersToText", () => {
  it("names a missing required peer as an incomplete install", () => {
    const peers: UnavailablePeers = [
      {
        packageName: "eslint",
        peer: "required",
        supported: "^9.39.5 || ^10.15.0",
        found: "not installed",
      },
    ];

    const text = mapUnavailablePeersToText({ peers });

    expect(text).toBe(
      "eslint found not installed, supported ^9.39.5 || ^10.15.0: eslint is a required peer of @hailstails/hone, so this install is incomplete; add a supported version to the devDependencies of the repository root and reinstall",
    );
  });

  it("asks for a supported version of an optional peer that is missing", () => {
    const peers: UnavailablePeers = [
      {
        packageName: "@typescript-eslint/eslint-plugin",
        peer: "optional",
        supported: "^8.73.0",
        found: "not installed",
      },
    ];

    const text = mapUnavailablePeersToText({ peers });

    expect(text).toBe(
      "@typescript-eslint/eslint-plugin found not installed, supported ^8.73.0: add a supported version to the devDependencies of the repository root",
    );
  });

  it("names every peer and asks for a supported version of each", () => {
    const peers: UnavailablePeers = [
      { packageName: "eslint", peer: "required", supported: "^10.15.0", found: "8.57.0" },
      {
        packageName: "@typescript-eslint/parser",
        peer: "required",
        supported: "^8.73.0",
        found: "not installed",
      },
    ];

    const text = mapUnavailablePeersToText({ peers });

    expect(text).toBe(
      "eslint found 8.57.0, supported ^10.15.0; @typescript-eslint/parser found not installed, supported ^8.73.0: add a supported version of each to the devDependencies of the repository root",
    );
  });
});
