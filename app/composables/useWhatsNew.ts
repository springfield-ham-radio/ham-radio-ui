import { APP_NAME } from '~/utils/app-name';
import { APP_VERSION } from '~/utils/app-version';
import { compareReleaseVersions } from '~/utils/release-notes';
import {
  releaseNotesHaveUserFacingNotes,
  releaseNotesHistory,
} from '~/utils/release-notes-history';
import { decideWhatsNewAnnouncement } from '~/utils/whats-new-announce';
import { readWhatsNewSettings, writeWhatsNewSettings } from '~/utils/whats-new-settings';

const WHATS_NEW_TOAST_ID = 'whats-new';

export function useWhatsNew() {
  const toast = useToast();
  const router = useRouter();
  const { persisted, shellOpen: onboardingOpen } = useOnboarding();

  const lastSeenVersion = useState<string | undefined>(
    'whats-new-last-seen',
    () => readWhatsNewSettings().lastSeenVersion,
  );
  const seenBeforeLaunch = useState<string | undefined>(
    'whats-new-seen-before-launch',
    () => readWhatsNewSettings().lastSeenVersion,
  );
  const onboardingDoneAtLaunch = useState<boolean | undefined>('whats-new-onboarding-done-at-launch', () => undefined);

  const entries = computed(() => releaseNotesHistory());

  function isNew(version: string): boolean {
    const baseline = seenBeforeLaunch.value;

    if (!baseline) {
      return false;
    }

    return compareReleaseVersions(version, baseline) > 0;
  }

  function markSeen(version: string = APP_VERSION): void {
    lastSeenVersion.value = version;
    writeWhatsNewSettings({ lastSeenVersion: version });
  }

  function announceIfNeeded(): void {
    onboardingDoneAtLaunch.value ??= persisted.value?.status === 'completed';

    const current = APP_VERSION;
    const decision = decideWhatsNewAnnouncement({
      current,
      lastSeen: lastSeenVersion.value,
      onboardingDone: onboardingDoneAtLaunch.value,
      onboardingOpen: onboardingOpen.value,
      currentHasUserFacingNotes: releaseNotesHaveUserFacingNotes(current),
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

  return {
    entries,
    lastSeenVersion,
    seenBeforeLaunch,
    isNew,
    announceIfNeeded,
    markSeen,
  };
}
