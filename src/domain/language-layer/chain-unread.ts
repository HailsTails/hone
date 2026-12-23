import type { ApiLoadFailure } from "../report/api-load-failure.ts";

export type ChainUnread = { readonly kind: "chain-not-read"; readonly failure: ApiLoadFailure };
