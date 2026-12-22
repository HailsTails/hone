export type RequestLine =
  | { readonly kind: "line"; readonly line: string }
  | { readonly kind: "ended" };

export type RequestLinesPort = {
  readonly read: () => Promise<RequestLine>;
};
