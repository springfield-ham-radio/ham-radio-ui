import { compileChannelSchema } from '~/utils/channel-schema';
import { compileDriverDraft } from '~/utils/driver-compile';
import { compileMemoryMap } from '~/utils/memory-map';
import {
  driverDocumentDirty,
  readStoredDriverEditor,
  writeStoredDriverEditor,
  type DriverDocumentState,
  type DriverOriginKind,
} from '~/utils/driver-document-state';
import {
  DRIVER_EDITOR_SECTIONS,
  type DriverDraft,
  type DriverEditorSection,
  type DriverStepDraft,
} from '~/utils/driver-draft';

export interface ReplaceDraftOptions {
  origin: DriverOriginKind;
  filePath?: string;
  fileName?: string;
}

/**
 * In-progress driver kept across the Driver page and the section forms.
 */
export function useDriverDraft() {
  const documentState = useState<DriverDocumentState>('driver-editor-document', () => ({ origin: 'new' }));
  const draft = useState<DriverDraft>('driver-editor-draft', () => {
    const stored = readStoredDriverEditor();
    documentState.value = stored.document;
    return stored.draft;
  });
  const fileMissing = useState('driver-editor-file-missing', () => false);

  const sectionState = useState<string>('driver-editor-section', () => 'setup');
  const section = computed<DriverEditorSection>({
    get() {
      const value = sectionState.value;

      if ((DRIVER_EDITOR_SECTIONS as readonly string[]).includes(value)) {
        return value as DriverEditorSection;
      }

      return 'setup';
    },
    set(value) {
      sectionState.value = value;
    },
  });
  const readStepId = useState<string | undefined>('driver-editor-read-step', () => undefined);
  const writeStepId = useState<string | undefined>('driver-editor-write-step', () => undefined);
  const compiled = computed(() => compileDriverDraft(draft.value));
  const channelSchema = computed(() => compileChannelSchema(draft.value.channelSchema));
  const memoryMap = computed(() => compileMemoryMap(draft.value.memoryMap));

  function persist(): void {
    writeStoredDriverEditor({ draft: draft.value, document: documentState.value });
  }

  function commit(next: DriverDraft): void {
    draft.value = next;
    persist();
  }

  function patch(partial: Partial<DriverDraft>): void {
    commit({ ...draft.value, ...partial });
  }

  function replaceDraft(next: DriverDraft, options: ReplaceDraftOptions): void {
    readStepId.value = next.readSteps[0]?.id;
    writeStepId.value = next.writeSteps[0]?.id;
    draft.value = next;
    fileMissing.value = false;
    documentState.value = { ...options, savedSnapshot: compileDriverDraft(next).json };
    persist();
  }

  /** Without `filePath` (browser download) the document stays unlinked, so the next Save downloads again. */
  function markSaved(savedJson: string, fileName: string, filePath?: string): void {
    documentState.value = filePath
      ? { ...documentState.value, origin: 'file', filePath, fileName, savedSnapshot: savedJson }
      : { ...documentState.value, fileName, savedSnapshot: savedJson };
    fileMissing.value = false;
    persist();
  }

  function markFileMissing(): void {
    if (documentState.value.filePath) {
      fileMissing.value = true;
    }
  }

  function isDirty(): boolean {
    return driverDocumentDirty(compiled.value.json, documentState.value.savedSnapshot);
  }

  function updateReadStep(step: DriverStepDraft): void {
    commit({
      ...draft.value,
      readSteps: draft.value.readSteps.map((item) => (item.id === step.id ? step : item)),
    });
  }

  function updateWriteStep(step: DriverStepDraft): void {
    commit({
      ...draft.value,
      writeSteps: draft.value.writeSteps.map((item) => (item.id === step.id ? step : item)),
    });
  }

  return {
    draft,
    document: documentState,
    fileMissing,
    section,
    readStepId,
    writeStepId,
    compiled,
    channelSchema,
    memoryMap,
    patch,
    replaceDraft,
    markSaved,
    markFileMissing,
    isDirty,
    updateReadStep,
    updateWriteStep,
  };
}
