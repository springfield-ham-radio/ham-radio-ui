import { recordPreferencesReturnFrom } from '~/utils/preferences-return';

export default defineNuxtPlugin(() => {
  const router = useRouter();

  router.beforeEach((to, from) => {
    if (to.path.startsWith('/preferences') && !from.path.startsWith('/preferences')) {
      recordPreferencesReturnFrom(from.fullPath);
    }
  });
});