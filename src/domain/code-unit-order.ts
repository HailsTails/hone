export const compareCodeUnits = (request: {
  readonly left: string;
  readonly right: string;
}): number => {
  if (request.left < request.right) {
    return -1;
  }
  return request.left > request.right ? 1 : 0;
};
