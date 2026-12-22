import type { PathPort } from "../../../../application/ports/host/path-port.ts";
import { RECORDS_FOLDER } from "../../../../domain/records/hone-records/records-layout.ts";
import type { AbsolutePath } from "../../../../domain/repository/absolute-path-types.ts";
import { isRepoPath } from "../../../../domain/repository/repo-path.ts";
import type { ExecutionSession, SessionAsked } from "../../../node/process/execution-session.ts";

type MeasurementAsk = {
  readonly arguments: readonly string[];
  readonly repoRoot: AbsolutePath;
  readonly text: string;
};

export type MeasurementSessions = {
  readonly ask: (request: MeasurementAsk) => Promise<SessionAsked>;
  readonly closeReaching: (request: { readonly path: string }) => void;
  readonly close: () => void;
};

type OpenedSession = {
  readonly session: ExecutionSession;
  readonly arguments: readonly string[];
  readonly repoRoot: AbsolutePath;
};

type WriteReach = "reaches-the-repository" | "outside-what-a-child-loads";

const compareArguments = (request: {
  readonly opened: OpenedSession;
  readonly asked: MeasurementAsk;
}): "same" | "different" =>
  request.opened.arguments.join("\0") === request.asked.arguments.join("\0") ? "same" : "different";

const mapWriteToReach = (request: {
  readonly path: Pick<PathPort, "relative">;
  readonly repoRoot: AbsolutePath;
  readonly written: string;
}): WriteReach => {
  const location = request.path.relative({ from: request.repoRoot, to: request.written });
  if (location.relation === "different-root") return "outside-what-a-child-loads";
  return isRepoPath(location.path) && !location.path.startsWith(`${RECORDS_FOLDER}/`)
    ? "reaches-the-repository"
    : "outside-what-a-child-loads";
};

export const createMeasurementSessions = (options: {
  readonly open: (request: { readonly arguments: readonly string[] }) => ExecutionSession;
  readonly path: Pick<PathPort, "relative">;
}): MeasurementSessions => {
  const opened: OpenedSession[] = [];
  return {
    ask: (asked) => {
      const current = opened.find(
        (session) => compareArguments({ opened: session, asked }) === "same",
      );
      if (current !== undefined) {
        return current.session.ask({ text: asked.text });
      }
      const session = options.open({ arguments: asked.arguments });
      opened.push({ session, arguments: asked.arguments, repoRoot: asked.repoRoot });
      return session.ask({ text: asked.text });
    },
    closeReaching: ({ path: written }) => {
      const reached = opened.filter(
        ({ repoRoot }) =>
          mapWriteToReach({ path: options.path, repoRoot, written }) === "reaches-the-repository",
      );
      reached.forEach((each) => {
        opened.splice(opened.indexOf(each), 1);
        each.session.close();
      });
    },
    close: () => {
      opened.splice(0).forEach(({ session }) => {
        session.close();
      });
    },
  };
};
