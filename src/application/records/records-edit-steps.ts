import type {
  RecordsDocument,
  RecordsEdit,
} from "../../domain/records/hone-records/records-edit.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";

export type RecordsEditStep = (request: {
  readonly documents: readonly RecordsDocument[];
}) => RecordsEdit;

type EditState = {
  readonly documents: readonly RecordsDocument[];
  readonly edit: RecordsEdit;
};

const NO_EDIT: RecordsEdit = { write: [], remove: [], removed: [] };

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
      removed: [...request.state.edit.removed, ...request.edit.removed],
    },
  };
};

export const createRecordsEdit = (request: {
  readonly documents: readonly RecordsDocument[];
  readonly steps: readonly RecordsEditStep[];
}): RecordsEdit =>
  request.steps.reduce<EditState>(
    (state, step) => createEditState({ state, edit: step({ documents: state.documents }) }),
    { documents: request.documents, edit: NO_EDIT },
  ).edit;
