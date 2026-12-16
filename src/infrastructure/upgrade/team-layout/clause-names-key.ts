export const CLAUSE_SEPARATOR = "#";

export const mapClauseToNamesKey = (request: {
  readonly discipline: string;
  readonly clause: string;
}): string => `${request.discipline}${CLAUSE_SEPARATOR}${request.clause}`;
