import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { ImportsRewriterOf } from "../../../application/ports/upgrade/version-one-team-layout.ts";
import {
  loadParsePort,
  type TypeScriptPeers,
} from "../../engines/walker/runner/toolchain/typescript-toolchain.ts";
import { createImportsRewrittenOf } from "./moved-imports.ts";

export const createImportsRewriterOf =
  (options: { readonly peers: TypeScriptPeers; readonly path: PathPort }): ImportsRewriterOf =>
  async () => {
    const parse = await loadParsePort({ peers: options.peers });
    return parse.outcome === "failed"
      ? {
          outcome: "failed",
          error: { kind: "runner-failed", mechanism: "walker", failure: parse.error },
        }
      : {
          outcome: "ok",
          value: createImportsRewrittenOf({ path: options.path, parse: parse.value }),
        };
  };
