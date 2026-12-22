# A mocked double passed to expect

```ts
declare const send: (text: string) => void;
declare const notify: (send: (text: string) => void) => void;
notify(send);
expect(vi.mocked(send)).toHaveBeenCalledWith("ready");
```

Bind the typed double first:

```ts
declare const send: (text: string) => void;
declare const notify: (send: (text: string) => void) => void;
const sent = vi.mocked(send);

notify(send);

expect(sent).toHaveBeenCalledWith("ready");
```
