export const createHeldRead = <Value>(request: { readonly read: () => Value }): (() => Value) => {
  const held = new Map<"read", Value>();
  return () => {
    const earlier = held.get("read");
    if (earlier !== undefined) {
      return earlier;
    }
    const firstRead = request.read();
    held.set("read", firstRead);
    return firstRead;
  };
};
