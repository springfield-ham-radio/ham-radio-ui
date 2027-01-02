<script setup lang="ts">
import { aprsConversationCall, aprsConversations, aprsHeardAudience } from '~/utils/aprs-conversations';
import type { AprsHostMessage } from '~/utils/aprs-host-session';
import { landingAprsExampleMessages } from '~/utils/landing-dev-fixture';
import { landingFixtureEnabled } from '~/utils/landing-fixture-guard';
import {
  APRS_MESSAGE_ATTEMPTS,
  APRS_MESSAGE_RETRY_MS,
  APRS_MESSAGE_TEXT_MAX,
  aprsOwnCallsignBlock,
  callsignError,
} from '~/utils/aprs-message';
import {
  aprsMessageRetryBadgeLabel,
  aprsMessageSendShortcut,
  aprsMessageSendShortcutLabel,
} from '~/utils/aprs-message-shortcut';
import { macKeyboardUi } from '~/utils/runtime-platform';
import { useCallsignNames } from '~/composables/useCallsignNames';

const props = defineProps<{
  cardId?: string;
  mine: string;
}>();

const emit = defineEmits<{
  'focus-mine': [];
  count: [count: number];
}>();

const route = useRoute();
const { panels: developerPanels } = useDeveloperPanels();
const landingFixture = computed(() => landingFixtureEnabled(import.meta.dev, route.query.fixture));
const example = computed(() => import.meta.dev && (route.query.fixture === 'aprs-messages' || route.query.fixture === 'aprs-host-trace'));
const landingAprsMessagesReady = useState('landing-aprs-messages-ready', () => false);
const host = useAprsHost();
const { settings: callsignSettings, entryFor, requestVisible } = useCallsignNames();
const { send, cancel } = host;
const snapshot = computed(() => (props.cardId ? host.snapshots.value[props.cardId] : undefined));

const text = ref('');
const selectedCall = ref<string | undefined>();
const showChat = ref(false);
const drafting = ref(false);
const draftCall = ref('');
const draftError = ref<string | undefined>();

if (props.cardId) {
  host.watchCard(props.cardId);
}

const exampleMessages: AprsHostMessage[] = [
  {
    key: 'example-overheard',
    direction: 'in',
    other: 'KF5UFJ-1',
    text: 'Sample heard on the channel. Not addressed to this station.',
    addressee: 'K5KTF-4',
    status: 'heard',
    at: 1_700_000_000_000,
  },
  {
    key: 'example-in',
    direction: 'in',
    other: 'KF5UFJ-7',
    text: 'Sample line addressed to N0CALL. Not from a radio.',
    addressee: 'N0CALL',
    status: 'heard',
    at: 1_700_000_100_000,
  },
  {
    key: 'example-out',
    direction: 'out',
    other: 'KF5UFJ-7',
    text: 'Sample reply. Send was not used, so this was not sent.',
    addressee: 'KF5UFJ-7',
    status: 'blocked',
    detail: 'Sample only. Send was not used.',
    at: 1_700_000_200_000,
  },
];

const messages = computed(() => [
  ...(landingFixture.value ? landingAprsExampleMessages() : example.value ? exampleMessages : []),
  ...(snapshot.value?.messages ?? []),
]);
const conversations = computed(() => aprsConversations(messages.value));
const thread = computed(() => conversations.value.find((row) => row.callsign === selectedCall.value)?.messages ?? []);
const sendBlocked = computed(() => aprsOwnCallsignBlock(props.mine));
const sendHintIdBase = useId();
const sendBlockId = computed(() => (sendBlocked.value ? `aprs-send-mine-${props.cardId ?? sendHintIdBase}` : undefined));

const statusLabel: Record<AprsHostMessage['status'], string> = {
  heard: 'Heard',
  'waiting-ack': 'Waiting for ack',
  acked: 'Acked',
  rejected: 'Rejected',
  'timed-out': 'No ack',
  cancelled: 'Cancelled',
  blocked: 'Not sent',
};

const statusColor: Record<AprsHostMessage['status'], 'neutral' | 'success' | 'warning' | 'error'> = {
  heard: 'neutral',
  'waiting-ack': 'warning',
  acked: 'success',
  rejected: 'error',
  'timed-out': 'error',
  cancelled: 'neutral',
  blocked: 'neutral',
};

function openCall(callsign: string): void {
  selectedCall.value = callsign;
  showChat.value = true;
  drafting.value = false;
}

function onNewMessage(): void {
  drafting.value = true;
  draftError.value = undefined;
}

function onOpenDraft(): void {
  const call = aprsConversationCall(draftCall.value);
  draftError.value = call ? undefined : (callsignError(draftCall.value) ?? 'Enter a callsign.');

  if (!call) {
    return;
  }

  draftCall.value = '';
  openCall(call);
}

function onBack(): void {
  showChat.value = false;
  selectedCall.value = undefined;
}

watch(
  conversations,
  (rows) => {
    emit('count', rows.length);
    requestVisible(rows.map((row) => row.callsign));
  },
  { immediate: true },
);

function conversationName(call: string): string | undefined {
  if (!callsignSettings.value.enabled) {
    return undefined;
  }

  return entryFor(call)?.name?.trim();
}

watch(
  () => [landingFixture.value, conversations.value.length, drafting.value, selectedCall.value] as const,
  () => {
    if (!landingFixture.value) {
      landingAprsMessagesReady.value = false;
      return;
    }

    landingAprsMessagesReady.value =
      conversations.value.some((row) => row.callsign === 'W5XYZ') &&
      selectedCall.value === 'W5XYZ' &&
      showChat.value &&
      thread.value.length >= 3 &&
      !drafting.value;
  },
  { immediate: true },
);

watch(
  landingFixture,
  (active) => {
    if (!active) {
      return;
    }

    const thread = conversations.value.find((row) => row.callsign === 'W5XYZ');

    if (thread) {
      openCall('W5XYZ');
    }
  },
  { immediate: true },
);

const retryBadge = computed(() =>
  aprsMessageRetryBadgeLabel(APRS_MESSAGE_ATTEMPTS, APRS_MESSAGE_RETRY_MS / 1000),
);

const sendShortcutLabel = computed(() => aprsMessageSendShortcutLabel(macKeyboardUi()));
const sending = ref(false);
const toast = useToast();

function onComposerKeydown(event: KeyboardEvent): void {
  if (aprsMessageSendShortcut(event)) {
    void onSend();
  }
}

async function onSend(): Promise<void> {
  if (!props.cardId || sendBlocked.value || sending.value || text.value.trim().length === 0) {
    return;
  }

  sending.value = true;

  try {
    const message = await send(props.cardId, {
      mine: props.mine,
      to: selectedCall.value ?? '',
      text: text.value,
    });

    if (!message) {
      return;
    }

    if (message.status !== 'blocked') {
      text.value = '';
    }

    openCall(message.other);
  } catch (cause) {
    toast.add({
      title: 'APRS message not sent',
      description: cause instanceof Error ? cause.message : String(cause),
      color: 'error',
      icon: 'i-lucide-circle-alert',
    });
  } finally {
    sending.value = false;
  }
}

defineExpose({ openCall });

function onCancel(key: string): void {
  if (!props.cardId) {
    return;
  }

  cancel(props.cardId, key);
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-auto py-2">
    <div class="@container flex min-h-0 flex-1 flex-col gap-3">
      <p class="text-xs text-muted">
        Messages on this connection. Nothing here is saved, and the radio’s stored messages are not read.<template v-if="developerPanels.radioDebug"> The byte log is under Debug → APRS.</template>
        <template v-if="example"> The KF5UFJ lines are sample text.</template>
      </p>

      <div class="grid min-h-0 gap-3 @min-[42rem]:grid-cols-[18rem_1fr]">
        <div class="min-h-0 flex-col gap-2" :class="showChat ? 'hidden @min-[42rem]:flex max-md:hidden' : 'flex'">
          <div class="flex items-center justify-between gap-2">
            <p class="text-sm font-medium text-highlighted">Callsigns</p>
            <UButton size="xs" color="neutral" variant="outline" icon="i-lucide-square-pen" label="New message" @click="onNewMessage" />
          </div>
          <form v-if="drafting" class="flex flex-col gap-2 rounded-md border border-default p-2" @submit.prevent="onOpenDraft">
            <UFormField label="Callsign" :error="draftError" description="Opening a callsign does not send.">
              <UInput v-model="draftCall" class="w-full" placeholder="KF5UFJ-7" autocapitalize="characters" />
            </UFormField>
            <div class="flex justify-end gap-1.5">
              <UButton size="xs" color="neutral" variant="ghost" label="Cancel" type="button" @click="drafting = false" />
              <UButton size="xs" color="neutral" variant="outline" label="Open" type="submit" />
            </div>
          </form>
          <p v-if="conversations.length === 0" class="py-6 text-sm text-muted">No messages this session.</p>
          <div v-else class="flex flex-col">
            <button
              v-for="row in conversations"
              :key="row.callsign"
              type="button"
              class="flex flex-col gap-0.5 border-b border-default px-2 py-2 text-left"
              :class="row.callsign === selectedCall ? 'bg-elevated' : ''"
              @click="openCall(row.callsign)"
            >
              <span class="flex items-baseline justify-between gap-2">
                <span class="min-w-0 truncate text-sm">
                  <span class="font-mono text-highlighted">{{ row.callsign }}</span>
                  <span v-if="conversationName(row.callsign)" class="text-muted"> · {{ conversationName(row.callsign) }}</span>
                </span>
                <TimeText class="shrink-0 text-xs text-muted" variant="time" :value="row.latest.at" />
              </span>
              <span class="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <span class="min-w-0 truncate text-xs text-muted">{{ row.latest.text }}</span>
                <UBadge
                  v-if="!landingFixture || row.latest.status !== 'blocked'"
                  class="max-w-full shrink-0 self-start"
                  :label="statusLabel[row.latest.status]"
                  :color="statusColor[row.latest.status]"
                  variant="subtle"
                />
              </span>
            </button>
          </div>
        </div>

        <div
          class="min-h-72 flex-col gap-3 rounded-md border border-default p-3"
          :class="showChat ? 'flex' : 'hidden @min-[42rem]:flex max-md:hidden'"
        >
          <div class="flex items-center gap-2">
            <UButton v-if="selectedCall" size="xs" color="neutral" variant="ghost" icon="i-lucide-chevron-left" label="Back" @click="onBack" />
            <p class="min-w-0 truncate text-sm">
              <span class="font-mono text-highlighted">{{ selectedCall ?? 'No callsign selected' }}</span>
              <span v-if="selectedCall && conversationName(selectedCall)" class="text-muted"> · {{ conversationName(selectedCall) }}</span>
            </p>
          </div>
          <div class="flex min-h-24 flex-1 flex-col gap-2 overflow-auto pb-6">
            <p v-if="!selectedCall" class="text-sm text-muted">Choose a callsign. That does not send.</p>
            <p v-else-if="thread.length === 0" class="text-sm text-muted">No messages with {{ selectedCall }} yet. Send is the only control that writes.</p>
            <div
              v-for="message in thread"
              :key="message.key"
              class="flex max-w-[85%] flex-col gap-1 rounded-md px-3 py-2"
              :class="message.direction === 'out' ? 'self-end bg-elevated' : 'self-start border border-default'"
            >
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-mono text-xs text-muted">{{ message.direction === 'out' ? 'You' : message.other }}</span>
                <UBadge
                  v-if="message.direction === 'out'"
                  :label="statusLabel[message.status]"
                  :color="statusColor[message.status]"
                  variant="subtle"
                />
                <span v-else class="text-xs text-muted">{{ aprsHeardAudience(message, mine) }}</span>
                <UButton
                  v-if="message.status === 'waiting-ack'"
                  size="xs"
                  color="neutral"
                  variant="ghost"
                  label="Cancel"
                  @click="onCancel(message.key)"
                />
              </div>
              <p class="text-sm">{{ message.text }}</p>
              <p v-if="message.detail && !(landingFixture && message.status === 'blocked')" class="text-xs text-muted">
                {{ message.detail }}
              </p>
              <p class="text-xs text-muted"><TimeText variant="time" :value="message.at" /></p>
            </div>
          </div>

          <div v-if="selectedCall" class="grid gap-2 border-t border-default pt-3">
            <UFormField label="Message" :description="`${text.length}/${APRS_MESSAGE_TEXT_MAX}`">
              <UTextarea
                v-model="text"
                class="w-full"
                :rows="2"
                :maxlength="APRS_MESSAGE_TEXT_MAX"
                placeholder="Message text"
                @keydown="onComposerKeydown"
              />
            </UFormField>
            <div class="flex items-center justify-between gap-2">
              <RadioStatusPill kind="neutral" :label="retryBadge" />
              <span class="text-xs text-muted">{{ sendShortcutLabel }}</span>
              <div class="flex shrink-0 items-center gap-2">
                <button
                  v-if="sendBlocked"
                  :id="sendBlockId"
                  type="button"
                  class="text-xs text-muted underline"
                  @click="emit('focus-mine')"
                >
                  {{ sendBlocked }}
                </button>
                <UButton
                  color="primary"
                  icon="i-lucide-send"
                  label="Send"
                  :loading="sending"
                  :disabled="!cardId || !!sendBlocked || text.trim().length === 0"
                  :aria-describedby="sendBlockId"
                  @click="onSend"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
