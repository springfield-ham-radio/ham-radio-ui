import { APP_NAME } from '~/utils/app-name';
import { APP_VERSION } from '~/utils/app-version';
import { releaseNotesEntryHasUserFacingNotes } from '~/utils/release-notes-display';
import { releaseNotesFor, releaseNotesHistory } from '~/utils/release-notes-history';
import { decideWhatsNewAnnouncement } from '~/utils/whats-new-announce';
import { readWhatsNewSettings, writeWhatsNewSettings } from '~/utils/whats-new-settings';

const WHATS_NEW_TOAST_ID = 'whats-new';

export function useWhatsNew() {
  const toast = useToast();
  const router = useRouter();
  const { persisted, shellOpen: onboardingOpen } = useOnboarding();

  const lastSeenVersion = useState<string | undefined>('whats-new-last-seen', () => undefined);
  const hydrated = useState('whats-new-settings-hydrated', () => false);

  const entries = computed(() => releaseNotesHistory());

  const onboardingDone = computed(() => persisted.value?.status === 'completed');

  function loadSettings(): void {
    lastSeenVersion.value = readWhatsNewSettings().lastSeenVersion;
    hydrated.value = true;
  }

  function markSeen(version: string = APP_VERSION): void {
    lastSeenVersion.value = version;
    writeWhatsNewSettings({ lastSeenVersion: version });
  }

  function announceIfNeeded(): void {
    if (!import.meta.client || !hydrated.value) {
      return;
    }

    const current = APP_VERSION;
    const entry = releaseNotesFor(current);
    const decision = decideWhatsNewAnnouncement({
      current,
      lastSeen: lastSeenVersion.value,
      onboardingDone: onboardingDone.value,
      onboardingOpen: onboardingOpen.value,
      currentHasUserFacingNotes: releaseNotesEntryHasUserFacingNotes(entry),
    });

    if (decision.record) {
      markSeen(current);
    }

    if (!decision.announce) {
      return;
    }

    toast.add({
      id: WHATS_NEW_TOAST_ID,
      title: `${APP_NAME} ${current} is installed`,
      icon: 'i-lucide-sparkles',
      color: 'primary',
      duration: 15_000,
      actions: [
        {
          label: "What's new",
          color: 'primary',
          onClick: () => {
            void router.push('/whats-new');
          },
        },
      ],
    });
  }

  if (import.meta.client && !hydrated.value) {
    loadSettings();
  }

  return {
    entries,
    lastSeenVersion,
    loadSettings,
    announceIfNeeded,
    markSeen,
  };
}