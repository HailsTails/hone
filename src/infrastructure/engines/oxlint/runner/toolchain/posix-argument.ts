const POSIX_ARGUMENT_OVERHEAD = 9;

export const measurePosixOxlintArgument = (argument: string): number =>
  Buffer.byteLength(argument) + POSIX_ARGUMENT_OVERHEAD;
