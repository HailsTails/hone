import { describe, expect, it } from "vitest";

import type { MeasureSpread } from "./speed-spread.ts";
import { mapSpeedSpreadsToText, mapSpeedVerdictToText } from "./speed-verdict-text.ts";
import type { SpeedVerdict } from "./speed-verdict.ts";

describe("mapSpeedVerdictToText", () => {
  it("states each measure's medians in milliseconds, its ratio and percentage over the baseline, allowance and verdict, then the run's", () => {
    const verdict: SpeedVerdict = {
      outcome: "fail",
      measures: [
        {
          measure: "coldCpu",
          outcome: "pass",
          baselineMedian: 40_000_400,
          headMedian: 41_000_000,
          ratio: 1.02499,
          allowancePercent: 5,
        },
        {
          measure: "coldWall",
          outcome: "pass",
          baselineMedian: 30_000.4,
          headMedian: 30_500,
          ratio: 1.0166,
          allowancePercent: 5,
        },
        {
          measure: "warmCpu",
          outcome: "fail",
          baselineMedian: 30_000_000,
          headMedian: 36_000_000,
          ratio: 1.2,
          allowancePercent: 10,
        },
        {
          measure: "warmWall",
          outcome: "pass",
          baselineMedian: 25_000,
          headMedian: 25_000,
          ratio: 1,
          allowancePercent: 5,
        },
      ],
    };

    const text = mapSpeedVerdictToText({ verdict });

    expect(text).toEqual(
      expect.stringMatching(
        /^speed-baseline: cold CPU: pass, [^\d\n]*\b40000 ms\b[^\d\n]*\b41000 ms\b[^\d\n]*\b1\.025\b[^\d\n+]*\+2\.5%[^\d\n]*\b5%[^\n]*\nspeed-baseline: cold wall: pass, [^\d\n]*\b30000 ms\b[^\d\n]*\b30500 ms\b[^\d\n]*\b1\.017\b[^\d\n+]*\+1\.7%[^\d\n]*\b5%[^\n]*\nspeed-baseline: warm CPU: fail, [^\d\n]*\b30000 ms\b[^\d\n]*\b36000 ms\b[^\d\n]*\b1\.200\b[^\d\n+]*\+20\.0%[^\d\n]*\b10%[^\n]*\nspeed-baseline: warm wall: pass, [^\d\n]*\b25000 ms\b[^\d\n]*\b25000 ms\b[^\d\n]*\b1\.000\b[^\d\n+]*0\.0%[^\d\n]*\b5%[^\n]*\nspeed-baseline: fail\n$/u,
      ),
    );
  });
});

describe("mapSpeedSpreadsToText", () => {
  it("states each measure's spread and the allowance it gives", () => {
    const spreads: readonly MeasureSpread[] = [
      { measure: "coldCpu", spreadPercent: 2.44, widestPairPercent: 9.5, allowancePercent: 3 },
      { measure: "coldWall", spreadPercent: 6, widestPairPercent: 12, allowancePercent: 6 },
      { measure: "warmCpu", spreadPercent: 1.25, widestPairPercent: 4, allowancePercent: 2 },
      { measure: "warmWall", spreadPercent: 0, widestPairPercent: 0, allowancePercent: 0 },
    ];

    const text = mapSpeedSpreadsToText({ spreads });

    expect(text).toEqual(
      expect.stringMatching(
        /^speed-baseline calibration: cold CPU\b[^\d\n]*\b2\.4%[^\d\n]*\b9\.5%[^\d\n]*\b3%[^\n]*\nspeed-baseline calibration: cold wall\b[^\d\n]*\b6\.0%[^\d\n]*\b12\.0%[^\d\n]*\b6%[^\n]*\nspeed-baseline calibration: warm CPU\b[^\d\n]*\b1\.3%[^\d\n]*\b4\.0%[^\d\n]*\b2%[^\n]*\nspeed-baseline calibration: warm wall\b[^\d\n]*\b0\.0%[^\d\n]*\b0\.0%[^\d\n]*\b0%[^\n]*\n$/u,
      ),
    );
  });
});
