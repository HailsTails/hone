import type { ExecutionSession, SessionAsked } from "../../../node/process/execution-session.ts";

export type ModuleTexts = ReadonlyMap<string, string>;

type MeasurementAsk = {
  readonly arguments: readonly string[];
  readonly modules: ModuleTexts;
  readonly text: string;
};

export type MeasurementSessions = {
  readonly ask: (request: MeasurementAsk) => Promise<SessionAsked>;
  readonly close: () => void;
};

type OpenedSession = {
  readonly session: ExecutionSession;
  readonly arguments: readonly string[];
  readonly modules: ModuleTexts;
};

const compareArguments = (request: {
  readonly opened: OpenedSession;
  readonly asked: MeasurementAsk;
}): "same" | "different" =>
  request.opened.arguments.join("\0") === request.asked.arguments.join("\0") ? "same" : "different";

const compareModules = (request: {
  readonly opened: OpenedSession;
  readonly asked: MeasurementAsk;
}): "same" | "different" => {
  const { opened, asked } = request;
  return opened.modules.size === asked.modules.size &&
    [...asked.modules].every(([file, text]) => opened.modules.get(file) === text)
    ? "same"
    : "different";
};

export const createMeasurementSessions = (options: {
  readonly open: (request: { readonly arguments: readonly string[] }) => ExecutionSession;
}): MeasurementSessions => {
  const opened: OpenedSession[] = [];
  return {
    ask: (asked) => {
      const placed = opened.findIndex(
        (session) => compareArguments({ opened: session, asked }) === "same",
      );
      const current = opened[placed];
      if (current !== undefined && compareModules({ opened: current, asked }) === "same") {
        return current.session.ask({ text: asked.text });
      }
      if (current !== undefined) {
        opened.splice(placed, 1);
        current.session.close();
      }
      const session = options.open({ arguments: asked.arguments });
      opened.push({ session, arguments: asked.arguments, modules: asked.modules });
      return session.ask({ text: asked.text });
    },
    close: () => {
      opened.splice(0).forEach(({ session }) => {
        session.close();
      });
    },
  };
};
