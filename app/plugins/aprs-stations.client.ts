import { initAprsStationPersistence, shutdownAprsStationPersistence } from '~/utils/aprs-station-persist';

export default defineNuxtPlugin(async () => {
  await initAprsStationPersistence();

  if (import.meta.client) {
    window.addEventListener('beforeunload', () => {
      void shutdownAprsStationPersistence();
    });
  }

});