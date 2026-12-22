# Logic inside a function the test passes on

```ts
declare const isInstalled: (fileKind: { readonly kindOf: (path: string) => "file" | "missing" }) => "installed" | "missing";
const installedFiles = ["bin/hone.js"];
expect(isInstalled({ kindOf: (path) => (installedFiles.includes(path) ? "file" : "missing") })).toBe("installed");
```

Make it a `vi.fn` with a written-out return, and check the call:

```ts
declare const isInstalled: (fileKind: { readonly kindOf: (path: string) => "file" | "missing" }) => "installed" | "missing";
const kindOf = vi.fn<(path: string) => "file" | "missing">().mockReturnValue("file");
const installed = isInstalled({ kindOf });

expect(installed).toBe("installed");
expect(kindOf).toHaveBeenCalledExactlyOnceWith("bin/hone.js");
```
