import type { ChainUnread } from "../../../domain/language-layer/chain-unread.ts";
import type {
  ChainReadingFailure,
  ChainUnheld,
} from "../../../domain/language-layer/rule-chain.ts";
import { mapApiLoadFailureToDetail } from "../load-failures/api-load-failure-text.ts";

export const mapChainFailureToReadingFailure = (request: {
  readonly failure: ChainUnheld | ChainUnread;
}): ChainReadingFailure => {
  switch (request.failure.kind) {
    case "chain-unheld":
      return request.failure;
    case "chain-not-read":
      return {
        kind: "chain-not-read",
        detail: mapApiLoadFailureToDetail({ failure: request.failure.failure }),
      };
  }
};
