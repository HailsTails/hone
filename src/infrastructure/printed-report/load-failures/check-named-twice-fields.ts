export const mapCheckNamedTwiceToFields = ({
  failure,
}: {
  readonly failure: { readonly check: string };
}): readonly string[] => [failure.check, "is named by more than one clause"];
