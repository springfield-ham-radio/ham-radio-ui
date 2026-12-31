export interface DriverEditorActions {
  save: () => void | Promise<void>;
  saveCopyAs: () => void | Promise<void>;
  openDriverFile: () => void | Promise<void>;
}

export function useDriverEditorActions() {
  const registered = useState<DriverEditorActions | undefined>('driver-editor-actions', () => undefined);

  function register(actions: DriverEditorActions): void {
    registered.value = actions;
  }

  function clear(): void {
    registered.value = undefined;
  }

  return { registered, register, clear };
}
