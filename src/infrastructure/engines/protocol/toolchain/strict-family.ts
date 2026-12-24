type StrictFamilyOption = "strict" | "strictNullChecks" | "useUnknownInCatchVariables";

type StrictFamilyOptions = Readonly<Partial<Record<StrictFamilyOption, boolean | undefined>>>;

const readTurnedOn = (request: {
  readonly compiler: object;
  readonly options: StrictFamilyOptions;
  readonly option: StrictFamilyOption;
}): unknown => {
  const { compiler, options, option } = request;
  return "getStrictOptionValue" in compiler && typeof compiler.getStrictOptionValue === "function"
    ? compiler.getStrictOptionValue(options, option)
    : (options[option] ?? options.strict);
};

export const readStrictFamilyOption = (request: {
  readonly compiler: object;
  readonly options: StrictFamilyOptions;
  readonly option: StrictFamilyOption;
}): "on" | "off" => (readTurnedOn(request) === true ? "on" : "off");
