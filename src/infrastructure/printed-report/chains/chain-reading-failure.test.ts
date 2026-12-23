import { describe, expect, it } from "vitest";

import { mapChainFailureToReadingFailure } from "./chain-reading-failure.ts";

describe("mapChainFailureToReadingFailure", () => {
  it("passes a chain no catalogue holds on whole", () => {
    const failure = { kind: "chain-unheld", name: "one-plcae", closest: ["one-place"] } as const;

    const published = mapChainFailureToReadingFailure({ failure });

    expect(published).toEqual(failure);
  });

  it("words a chain that could not be read as its load failure detail", () => {
    const failure = {
      kind: "chain-not-read",
      failure: {
        kind: "load-failed",
        failure: { kind: "file-unreadable", path: "/install/rules/a.json", detail: "EACCES" },
      },
    } as const;

    const published = mapChainFailureToReadingFailure({ failure });

    expect(published).toEqual({
      kind: "chain-not-read",
      detail: expect.stringMatching(/^file-unreadable \/install\/rules\/a\.json\b.*\bEACCES$/u),
    });
  });
});
