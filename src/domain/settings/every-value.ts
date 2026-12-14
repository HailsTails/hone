export const isEveryValue = <Key extends string, Narrowed extends string>(
  texts: Readonly<Record<Key, string>>,
  check: (text: string) => text is Narrowed,
): texts is Readonly<Record<Key, string>> & Readonly<Record<Key, Narrowed>> =>
  Object.values<string>(texts).every((text) => check(text));

export const listFailingValues = (request: {
  readonly texts: Readonly<Record<string, string>>;
  readonly check: (text: string) => boolean;
}): readonly string[] => Object.values(request.texts).filter((text) => !request.check(text));
