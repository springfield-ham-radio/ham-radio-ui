import type { SavedRadio, SavedRadioDraft } from '~/utils/saved-radios';

/**
 * The one create path for saved radios outside onboarding: Preferences → Radios
 * and the Radio page both call this.
 */
export function useAddSavedRadio() {
  const { addRadio } = useSavedRadios();
  const { syncRadioStationAntennas } = useStationAntennas();

  function addSavedRadio(
    draft: SavedRadioDraft,
    stationAntennaIds: readonly string[],
    options: { id?: string } = {},
  ): SavedRadio | undefined {
    const saved = addRadio(draft, undefined, options.id);

    if (!saved) {
      return undefined;
    }

    syncRadioStationAntennas(saved.id, saved.stationId, stationAntennaIds);
    return saved;
  }

  return { addSavedRadio };
}
