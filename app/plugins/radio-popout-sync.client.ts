import {
  applyRemoteRadioPopoutSession,
  hydrateRadioPopoutFromStorage,
  installRadioPopoutSyncListener,
} from '~/utils/radio-popout-sync';

export default defineNuxtPlugin(() => {
  if (!import.meta.client) {
    return;
  }

  const route = useRoute();
  const { patchSessionForPopoutSync, openGuestCardFromPopout } = useRadioPopoutSync();

  function popoutCardId(): string | undefined {
    if (route.path !== '/' || typeof route.query.popout !== 'string' || route.query.popout.length === 0) {
      return undefined;
    }

    return route.query.popout;
  }

  function hydrateFromStorage(cardId: string): void {
    hydrateRadioPopoutFromStorage(
      cardId,
      (session) => patchSessionForPopoutSync(cardId, session),
      (card) => openGuestCardFromPopout(card),
    );
  }

  const cardId = popoutCardId();

  if (cardId) {
    hydrateFromStorage(cardId);
  }

  const stop = installRadioPopoutSyncListener((syncedId) => {
    applyRemoteRadioPopoutSession(syncedId, (session) => patchSessionForPopoutSync(syncedId, session));
  });

  watch(
    () => route.query.popout,
    (next) => {
      if (typeof next === 'string' && next.length > 0) {
        hydrateFromStorage(next);
      }
    },
  );

  if (import.meta.hot) {
    import.meta.hot.dispose(() => stop());
  }
});
