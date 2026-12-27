import { createExtendedNamingCreate } from "../../runner/toolchain/extended-naming-create.ts";
import namingPlugin from "./naming-plugin.ts";

const rule = namingPlugin.rules["naming-convention"];

export default {
  meta: { name: "hone-oxlint-extended-naming", version: "0.0.0-local" },
  rules:
    rule === undefined
      ? {}
      : {
          "naming-convention": {
            ...rule,
            create: createExtendedNamingCreate({ create: rule.create }),
          },
        },
};
