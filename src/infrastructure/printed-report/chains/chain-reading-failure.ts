import type {
  ChainReadingFailure,
  ChainUnheld,
  ChainUnread,
} from "../../../domain/language-layer/rule-chain.ts";
import { mapEntryLoadFailureToDetail } from "../load-failures/entry-load-failure-text.ts";

export const mapChainFailureToReadingFailure = (request: {
  readonly failure: ChainUnheld | ChainUnread;
}): ChainReadingFailure => {
  switch (request.failure.kind) {
    case "chain-unheld":
      return request.failure;
    case "chain-not-read":
      return {
        kind: "chain-not-read",
        detail: mapEntryLoadFailureToDetail({ failure: request.failure.failure }),
      };
  }
};
