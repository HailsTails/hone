import { describe, expect, it } from "vitest";

import { clauseAddressSchema } from "../../discipline-exceptions-folder/clause-address.ts";
import { createNamespaceOwnershipRefusal } from "./version-one-namespace-ownership.ts";

const createRefusal = (request: {
  readonly address: string;
  readonly pluginNamespace: string;
}): string | undefined =>
  createNamespaceOwnershipRefusal({
    address: clauseAddressSchema.parse(request.address),
    pluginNamespace: request.pluginNamespace,
  });

describe("createNamespaceOwnershipRefusal", () => {
  it.each(["hone", "hone-cd1"])(
    "leaves the hone rule set free to use the namespace %s",
    (pluginNamespace) => {
      const refusal = createRefusal({ address: "CD-14#class-syntax", pluginNamespace });

      expect(refusal).toBeUndefined();
    },
  );

  it.each(["acme", "acme-extras"])(
    "lets the acme rule set use the namespace %s",
    (pluginNamespace) => {
      const refusal = createRefusal({ address: "acme/ACME-1#console-calls", pluginNamespace });

      expect(refusal).toBeUndefined();
    },
  );

  it.each(["hone", "hone-extras"])(
    "refuses a team rule set the namespace %s, which belongs to Hone",
    (pluginNamespace) => {
      const refusal = createRefusal({ address: "acme/ACME-1#console-calls", pluginNamespace });

      expect(refusal).toMatch(/belongs to Hone/);
    },
  );

  it.each(["other", "acmeco"])(
    "refuses the acme rule set the namespace %s, which it does not own",
    (pluginNamespace) => {
      const refusal = createRefusal({ address: "acme/ACME-1#console-calls", pluginNamespace });

      expect(refusal).toMatch(/not owned by the rule set acme/);
    },
  );
});
