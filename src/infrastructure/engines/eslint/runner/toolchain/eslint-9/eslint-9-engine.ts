import * as eslint9 from "eslint-9";
import { builtinRules } from "eslint-9/use-at-your-own-risk";
import { z } from "zod";

import type { ModuleLoaderPort } from "../../../../../../application/ports/host/module-loader-port.ts";
import { defaultNativeRuleSources, type NativeRuleSources } from "../../pieces/native-rules.ts";
import { defaultEslintToolchainModules, type EslintToolchainModules } from "../eslint-toolchain.ts";

export const eslint9ToolchainModules: EslintToolchainModules = {
  ...defaultEslintToolchainModules,
  eslint: () => Promise.resolve(eslint9),
};

const ESLINT_9_SOURCES: NativeRuleSources = {
  ...defaultNativeRuleSources,
  eslintCore: builtinRules,
};

const nativeRulePieceSchema = z.object({
  createPlugin: z.function({
    input: [z.custom<NativeRuleSources>((sources) => sources === ESLINT_9_SOURCES)],
    output: z.unknown(),
  }),
});

const pieceModuleUnderEslint9 = (request: { readonly pieceModule: unknown }): unknown => {
  const injected = nativeRulePieceSchema.safeParse(request.pieceModule);
  return injected.success
    ? { default: injected.data.createPlugin(ESLINT_9_SOURCES) }
    : request.pieceModule;
};

export const eslint9PieceModules = (request: {
  readonly base: ModuleLoaderPort;
}): ModuleLoaderPort => ({
  load: (load) =>
    request.base
      .load(load)
      .then((loaded) =>
        loaded.outcome === "failed"
          ? loaded
          : { outcome: "ok", value: pieceModuleUnderEslint9({ pieceModule: loaded.value }) },
      ),
});
