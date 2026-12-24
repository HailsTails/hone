import { z } from "zod";

import type { ModuleLoaderPort } from "../../../../../application/ports/host/module-loader-port.ts";
import { mapFailureToFailures } from "../../../../../domain/runner/runner-failure.ts";
import type { InstallForm } from "../../../../node/modules/install-layout.ts";
import { createDefaultModuleLoaderPort } from "../../../../node/modules/module-loader-port.ts";
import {
  createDefaultPackageLocationPort,
  type PackageLocationPort,
} from "../../../../node/modules/package-location-port.ts";
import type { ToolchainLoad } from "../../../protocol/toolchain/toolchain-load.ts";
import {
  loadedPeer,
  type PeerToolchain,
} from "../../../protocol/toolchain/toolchain-requirement.ts";
import { TYPESCRIPT_REQUIREMENT } from "../../../protocol/toolchain/typescript-peer-requirement.ts";
import {
  defaultTypeScriptModules,
  type SyntaxApi,
  type SyntaxNode,
  type TypeScriptModules,
  type TypeScriptParsePort,
} from "./typescript-parse.ts";

export type TypeScriptPeers = PeerToolchain<TypeScriptModules>;

export const defaultTypeScriptPeers = (options: {
  readonly installRoot: string;
  readonly installForm: InstallForm;
}): TypeScriptPeers => ({
  location: createDefaultPackageLocationPort(options),
  modules: defaultTypeScriptModules,
});

const syntaxApiModuleSchema = z.object({
  default: z.custom<SyntaxApi>(
    (syntaxApi) =>
      typeof syntaxApi === "object" &&
      syntaxApi !== null &&
      typeof Reflect.get(syntaxApi, "createSourceFile") === "function" &&
      typeof Reflect.get(syntaxApi, "version") === "string",
  ),
});

const unloadablePackage = (request: {
  readonly packageName: string;
  readonly detail: string;
}): Promise<never> =>
  Promise.reject(new Error(`${request.packageName} could not be loaded: ${request.detail}`));

const typeScriptModulesNamed = (request: {
  readonly packageName: string;
  readonly location: PackageLocationPort;
  readonly modules: ModuleLoaderPort;
}): TypeScriptModules => ({
  typescript: () => {
    const located = request.location.locate({ packageName: request.packageName });
    if (located.outcome === "failed") {
      return unloadablePackage({ packageName: request.packageName, detail: located.error.detail });
    }
    return request.modules
      .load({ path: located.value })
      .then((loaded) =>
        loaded.outcome === "failed"
          ? unloadablePackage({ packageName: request.packageName, detail: loaded.error.detail })
          : syntaxApiModuleSchema.parse(loaded.value),
      );
  },
});

export const typeScriptPeersNamed = (options: {
  readonly installRoot: string;
  readonly installForm: InstallForm;
  readonly packageName: string;
}): TypeScriptPeers => {
  const location = createDefaultPackageLocationPort(options);
  return {
    location,
    modules: typeScriptModulesNamed({
      packageName: options.packageName,
      location,
      modules: createDefaultModuleLoaderPort({}),
    }),
  };
};

const directChildren = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly node: SyntaxNode;
}): readonly SyntaxNode[] => {
  const collected: SyntaxNode[] = [];
  request.syntaxApi.forEachChild(request.node, (child) => {
    collected.push(child);
  });
  return collected;
};

export const createParsePort = (options: {
  readonly syntaxApi: SyntaxApi;
}): TypeScriptParsePort => ({
  syntaxApi: options.syntaxApi,
  parse: (request) =>
    options.syntaxApi.createSourceFile(
      request.fileName,
      request.source,
      options.syntaxApi.ScriptTarget.Latest,
      true,
    ),
  children: (request) => directChildren({ syntaxApi: options.syntaxApi, node: request.node }),
});

export const loadParsePort = (request: {
  readonly peers: TypeScriptPeers;
}): ToolchainLoad<TypeScriptParsePort> =>
  loadedPeer({
    requirement: TYPESCRIPT_REQUIREMENT,
    location: request.peers.location,
    load: request.peers.modules.typescript,
    versionOf: (loaded) => loaded.default.version,
  }).then((loaded) =>
    loaded.outcome === "failed"
      ? mapFailureToFailures(loaded)
      : { outcome: "ok", value: createParsePort({ syntaxApi: loaded.value.default }) },
  );
