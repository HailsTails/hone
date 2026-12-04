export type NoBaseRequest = { readonly kind: "none" };

export type BaseRequest = { readonly kind: "commit"; readonly revision: string } | NoBaseRequest;
