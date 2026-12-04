import type { RecordsDocument } from "../../domain/records/hone-records/hone-record.ts";
import type { RecordsEdit } from "../../domain/records/hone-records/records-edit.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import type { Result } from "../../domain/result.ts";
import type { RecordsEditFailure } from "../ports/records/records-editor.ts";

type Edited = Result<RecordsEdit, RecordsEditFailure>;

export type RecordsEditStep = (request: {
  readonly documents: readonly RecordsDocument[];
}) => Edited;

type EditState = {
  readonly documents: readonly RecordsDocument[];
  readonly edit: RecordsEdit;
};

const NO_EDIT: RecordsEdit = { write: [], remove: [] };

const mapEditToFiles = (request: { readonly edit: RecordsEdit }): ReadonlySet<RepoPath> =>
  new Set([...request.edit.write.map(({ file }) => file), ...request.edit.remove]);

const createDocuments = (request: {
  readonly documents: readonly RecordsDocument[];
  readonly edit: RecordsEdit;
}): readonly RecordsDocument[] => {
  const known = new Set(request.documents.map(({ file }) => file));
  const removed = new Set(request.edit.remove);
  return [
    ...request.documents
      .filter(({ file }) => !removed.has(file))
      .map((document) => request.edit.write.find(({ file }) => file === document.file) ?? document),
    ...request.edit.write.filter(({ file }) => !known.has(file)),
  ];
};

const createEditState = (request: {
  readonly state: EditState;
  readonly edit: RecordsEdit;
}): EditState => {
  const settled = mapEditToFiles(request);
  const written = new Set(request.edit.write.map(({ file }) => file));
  return {
    documents: createDocuments({ documents: request.state.documents, edit: request.edit }),
    edit: {
      write: [
        ...request.state.edit.write.filter(({ file }) => !settled.has(file)),
        ...request.edit.write,
      ],
      remove: [
        ...request.state.edit.remove.filter((file) => !written.has(file)),
        ...request.edit.remove,
      ],
    },
  };
};

export const createRecordsEdit = (request: {
  readonly documents: readonly RecordsDocument[];
  readonly steps: readonly RecordsEditStep[];
}): Edited => {
  const folded = request.steps.reduce<Result<EditState, RecordsEditFailure>>(
    (state, step) => {
      if (state.outcome === "failed") {
        return state;
      }
      const edited = step({ documents: state.value.documents });
      return edited.outcome === "failed"
        ? edited
        : { outcome: "ok", value: createEditState({ state: state.value, edit: edited.value }) };
    },
    { outcome: "ok", value: { documents: request.documents, edit: NO_EDIT } },
  );
  return folded.outcome === "failed" ? folded : { outcome: "ok", value: folded.value.edit };
};
