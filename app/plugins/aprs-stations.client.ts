import { initAprsStationPersistence } from '~/utils/aprs-station-persist';

export default defineNuxtPlugin(async () => {
  await initAprsStationPersistence();
});
