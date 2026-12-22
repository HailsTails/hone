import { describe, expect, it } from "vitest";

import { SPEED_MEASURES } from "./speed-samples.ts";

describe("SPEED_MEASURES", () => {
  it("lists the cold and warm CPU and wall measures, CPU first", () => {
    const measures = SPEED_MEASURES;

    expect(measures).toEqual(["coldCpu", "coldWall", "warmCpu", "warmWall"]);
  });
});
