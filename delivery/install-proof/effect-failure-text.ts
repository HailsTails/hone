import type { EffectFailure } from "./install-proof-ports.ts";

export const mapEffectFailureToText = (request: { readonly failure: EffectFailure }): string => {
  const { failure } = request;
  switch (failure.kind) {
    case "parser-text":
      return failure.text;
    case "path-not-absolute":
      return `${failure.path} is not an absolute path`;
  }
};
