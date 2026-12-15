import { defaultSwrStore, readSwrStore, type SwrStore } from '~/utils/antenna-swr';

export function antennaSwrStoreRef(): Ref<SwrStore> {
  return useState<SwrStore>('antenna-swr-store', () => defaultSwrStore());
}

export function antennaSwrHydratedRef(): Ref<boolean> {
  return useState('antenna-swr-store-hydrated', () => false);
}

export function syncAntennaSwrFromStorage(validAntennaIds: readonly string[]): void {
  if (!antennaSwrHydratedRef().value) {
    return;
  }

  antennaSwrStoreRef().value = readSwrStore(new Set(validAntennaIds));
}
