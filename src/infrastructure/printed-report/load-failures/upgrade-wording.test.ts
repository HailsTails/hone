import { describe, expect, it } from "vitest";

import { mapUpgradeWordingToCommand } from "./upgrade-wording.ts";

describe("mapUpgradeWordingToCommand", () => {
  it("names the upgrade command it is given", () => {
    const command = mapUpgradeWordingToCommand({ upgradeCommand: "node hone.js upgrade" });

    expect(command).toBe("node hone.js upgrade");
  });

  it("names plain hone upgrade when no command could be built", () => {
    const command = mapUpgradeWordingToCommand({ upgradeCommand: undefined });

    expect(command).toBe("hone upgrade");
  });
});
