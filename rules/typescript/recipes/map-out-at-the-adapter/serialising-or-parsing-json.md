# Serialising or parsing JSON

```ts
declare const publish: (request: { readonly id: string; readonly send: (text: string) => void }) => void;
const send = vi.fn<(text: string) => void>();
publish({ id: "a", send });
expect(send).toHaveBeenCalledWith(JSON.stringify({ id: "a" }));
```

Hand the adapter our own value, and leave the text to it:

```ts
declare const publish: (request: { readonly id: string; readonly send: (task: { readonly id: string }) => void }) => void;
const send = vi.fn<(task: { readonly id: string }) => void>();
publish({ id: "a", send });
expect(send).toHaveBeenCalledWith({ id: "a" });
```
