import type { CheckAddressText } from "../../../src/domain/language-layer/check-address-text.ts";
import type { Result } from "../../../src/domain/result.ts";
import type { CheckBinding } from "../../../src/domain/runner/check-binding.ts";
import type { ConfigBlock, ExampleBlock, LocatedBlock, PageBlock } from "./example-block.ts";
import type { RecipeExampleFailure } from "./recipe-example-failure.ts";

export type BlockTypeError =
  | { readonly kind: "in-a-block"; readonly block: ExampleBlock; readonly message: string }
  | { readonly kind: "outside-the-blocks"; readonly message: string };

export type TypeErrorsPort = {
  readonly read: (request: {
    readonly blocks: readonly ExampleBlock[];
  }) => readonly BlockTypeError[];
};

export type BlockFlag = {
  readonly block: LocatedBlock;
  readonly check: CheckAddressText;
  readonly lines: readonly number[];
};

export type BlockFlagsPort = {
  readonly read: (request: {
    readonly blocks: readonly ExampleBlock[];
    readonly bindings: readonly CheckBinding[];
  }) => Promise<Result<readonly BlockFlag[], RecipeExampleFailure>>;
};

export type ConfigFlagsPort = {
  readonly read: (request: {
    readonly blocks: readonly ConfigBlock[];
    readonly bindings: readonly CheckBinding[];
  }) => Promise<Result<readonly BlockFlag[], RecipeExampleFailure>>;
};

export type FlaggedFormsPort = {
  readonly read: (request: {
    readonly block: PageBlock;
    readonly check: CheckAddressText;
    readonly bindings: readonly CheckBinding[];
  }) => Promise<Result<readonly string[], RecipeExampleFailure>>;
};
