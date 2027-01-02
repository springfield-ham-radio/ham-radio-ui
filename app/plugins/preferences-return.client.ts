import { recordPreferencesReturnFrom, shouldRecordPreferencesReturnFrom } from '~/utils/preferences-return';

export default defineNuxtPlugin(() => {
  const router = useRouter();

  router.beforeEach((to, from) => {
    if (
      to.path.startsWith('/preferences') &&
      !from.path.startsWith('/preferences') &&
      shouldRecordPreferencesReturnFrom(from)
    ) {
      recordPreferencesReturnFrom(from.fullPath);
    }
  });
});
