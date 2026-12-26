import { describe, expect, it } from "vitest";

import { createExtendedNamingCreate as protocolCreate } from "../../../protocol/naming-extension/naming-extension.ts";
import { createExtendedNamingCreate } from "./extended-naming-create.ts";

describe("createExtendedNamingCreate for Oxlint pieces", () => {
  it("is the protocol's wrapper that adds the skipped names to a naming rule's listeners", () => {
    const wrapper = protocolCreate;

    const reexported = createExtendedNamingCreate;

    expect(reexported).toBe(wrapper);
  });
});
