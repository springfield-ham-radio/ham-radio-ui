import { ref } from 'vue';
import { vi } from 'vitest';

vi.stubGlobal('useUnsavedMemoryConfirm', () => ({
  confirmReplaceUnsaved: vi.fn(async () => true),
  confirmCloseDiscard: vi.fn(async () => true),
  confirmQuitUnsaved: vi.fn(async () => true),
  pending: ref(undefined),
  cancel: vi.fn(),
  discard: vi.fn(),
}));

