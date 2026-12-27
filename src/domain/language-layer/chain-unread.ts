import type { EntryLoadFailure } from "../report/entry-load-failure.ts";

export type ChainUnread = { readonly kind: "chain-not-read"; readonly failure: EntryLoadFailure };
