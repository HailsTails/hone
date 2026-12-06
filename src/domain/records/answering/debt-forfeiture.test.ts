import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../repository/repo-path.ts";
import type { TouchedSet } from "../../repository/touched-set.ts";
import { mapTouchedSetToDebtForfeiture } from "./debt-forfeiture.ts";

const ORDER_FILE = "src/orders/charge-order.ts";

const OTHER_FILE = "src/orders/refund-order.ts";

describe("whether a run forfeits the debt on a file", () => {
  it("forfeits debt on a file the measured change touched", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const touched: TouchedSet = { measured: "yes", paths: new Set([orderFile.value]) };

    const forfeiture = mapTouchedSetToDebtForfeiture({ touched, file: orderFile.value });

    expect(forfeiture).toBe("forfeits");
  });

  it("keeps debt on a file the measured change left alone", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");
    const otherFile = createRepoPath(OTHER_FILE);
    assert(otherFile.outcome === "ok");
    const touched: TouchedSet = { measured: "yes", paths: new Set([orderFile.value]) };

    const forfeiture = mapTouchedSetToDebtForfeiture({ touched, file: otherFile.value });

    expect(forfeiture).toBe("keeps");
  });

  it("keeps debt when the change could not be measured", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");

    const forfeiture = mapTouchedSetToDebtForfeiture({
      touched: { measured: "no", base: { state: "not-given" } },
      file: orderFile.value,
    });

    expect(forfeiture).toBe("keeps");
  });

  it("keeps debt when forfeiture is assessed elsewhere", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");

    const forfeiture = mapTouchedSetToDebtForfeiture({
      touched: { measured: "elsewhere" },
      file: orderFile.value,
    });

    expect(forfeiture).toBe("keeps");
  });

  it("keeps debt when forfeiture is left to a later change", () => {
    const orderFile = createRepoPath(ORDER_FILE);
    assert(orderFile.outcome === "ok");

    const forfeiture = mapTouchedSetToDebtForfeiture({
      touched: { measured: "later-change" },
      file: orderFile.value,
    });

    expect(forfeiture).toBe("keeps");
  });
});
