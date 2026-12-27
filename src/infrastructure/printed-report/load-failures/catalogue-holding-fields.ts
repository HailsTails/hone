export const mapRepeatToFields = ({
  holder,
  held,
}: {
  readonly holder: string;
  readonly held: string;
}): readonly string[] => [holder, held, "more than once"];

export const mapUnheldNameToFields = ({
  holder,
  name,
}: {
  readonly holder: string;
  readonly name: string;
}): readonly string[] => [`${holder} ${name}, which the catalogue does not hold`];
