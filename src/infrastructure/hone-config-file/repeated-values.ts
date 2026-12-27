export const mapValuesToRepeated = (values: readonly string[]): readonly string[] =>
  values.filter(
    (listed, position) =>
      values.indexOf(listed) === position && values.lastIndexOf(listed) !== position,
  );
