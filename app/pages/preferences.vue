<template>
  <div class="flex h-full min-h-0">
    <nav class="flex w-56 shrink-0 flex-col gap-0.5 border-r border-default bg-elevated p-3">
      <button
        v-for="section in sections"
        :key="section.id"
        type="button"
        class="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm font-medium transition-colors"
        :class="
          currentSection === section.id
            ? 'bg-primary text-inverted'
            : 'text-highlighted hover:bg-default/80'
        "
        :aria-current="currentSection === section.id ? 'page' : undefined"
        @click="selectSection(section.id)"
      >
        <span
          class="flex size-6 shrink-0 items-center justify-center rounded-md text-white"
          :class="section.tileClass"
        >
          <UIcon :name="section.icon" class="size-3.5" />
        </span>
        {{ section.label }}
      </button>
    </nav>

    <div class="flex min-h-0 flex-1 flex-col bg-muted">
      <header class="shrink-0 border-b border-default px-6 py-3">
        <div class="mx-auto flex w-full max-w-2xl flex-col gap-3">
          <h2 class="text-center text-sm font-semibold text-highlighted">{{ activeSection.label }}</h2>
          <div v-if="showSetupGuide" class="overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
            <div class="flex flex-wrap items-center justify-between gap-4 px-4 py-3">
              <div class="min-w-0">
                <p class="text-sm font-medium text-highlighted">Set up HamBench</p>
                <p class="text-xs text-muted">
                  Licenses, home, radios, and a first read. Skip any step except the last.
                </p>
              </div>
              <UButton
                label="Open setup guide"
                color="primary"
                icon="i-lucide-list-checks"
                class="shrink-0"
                @click="reopenOnboarding"
              />
            </div>
          </div>
        </div>
      </header>

      <div class="min-h-0 flex-1 overflow-y-auto">
        <div
          class="mx-auto flex w-full flex-col px-6 pt-2 pb-10"
          :class="currentSection === 'radios' || currentSection === 'drivers' || currentSection === 'stations' || currentSection === 'serial' || currentSection === 'backups' ? 'max-w-2xl' : 'max-w-xl'"
        >

        <section v-if="currentSection === 'appearance'" class="flex flex-col gap-4">
          <div class="overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
            <div class="flex items-center justify-between gap-4 px-4 py-3">
              <div class="min-w-0">
                <p class="text-sm font-medium text-highlighted">Theme</p>
                <p class="text-xs text-muted">Light, dark, or match the system appearance.</p>
              </div>
              <ThemeSelect />
            </div>
          </div>

          <div class="overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
            <div class="flex flex-col gap-3 px-4 py-3">
              <div class="flex items-center justify-between gap-4">
                <div class="min-w-0">
                  <p class="text-sm font-medium text-highlighted">Map style</p>
                  <p class="text-xs text-muted">
                    Basemap for the station log and the channel library. Match theme uses Liberty in light mode and Dark
                    in dark mode.
                  </p>
                </div>
                <MapStyleSelect />
              </div>
              <div>
                <label for="custom-map-style-url" class="text-sm font-medium text-highlighted">Custom style URL</label>
                <p class="mt-1 text-xs text-muted">
                  HTTPS link to a MapLibre style JSON. Leave blank to use OpenFreeMap for the style above.
                </p>
                <UInput
                  id="custom-map-style-url"
                  v-model="customMapStyleUrlInput"
                  class="mt-2 w-full"
                  color="neutral"
                  placeholder="https://…"
                  @blur="commitCustomMapStyleUrl"
                  @keydown.enter="commitCustomMapStyleUrl"
                />
              </div>
              <MapStylePreview />
            </div>
          </div>

          <div class="overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
            <div class="flex items-center justify-between gap-4 px-4 py-3">
              <div class="min-w-0">
                <p class="text-sm font-medium text-highlighted">Settings columns</p>
                <p class="text-xs text-muted">
                  How many fields to show per row on the Radio Settings tab and in channel editors.
                </p>
              </div>
              <SettingsColumnsSelect />
            </div>
          </div>

          <div class="overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
            <div class="flex items-center justify-between gap-4 px-4 py-3">
              <div class="min-w-0">
                <p class="text-sm font-medium text-highlighted">Radio menu numbers</p>
                <p class="text-xs text-muted">
                  Show each setting's front-panel menu number before its label, such as 500 My Callsign. Fields without a
                  menu number stay as they are. Settings sections do not change.
                </p>
              </div>
              <ClientOnly>
                <USwitch
                  :model-value="showMenuNumbers"
                  aria-label="Show radio menu numbers"
                  @update:model-value="setShowMenuNumbers"
                />
                <template #fallback>
                  <div class="h-5 w-9 rounded-full bg-elevated" />
                </template>
              </ClientOnly>
            </div>
          </div>
        </section>

        <section v-else-if="currentSection === 'updates'" class="flex flex-col gap-4">
          <div class="overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
            <div class="flex items-center justify-between gap-4 px-4 py-3">
              <div class="min-w-0">
                <p class="text-sm font-medium text-highlighted">Automatic updates</p>
                <p class="text-xs text-muted">
                  Check GitHub Releases on launch and every few hours, then download updates in the background.
                </p>
              </div>
              <USwitch
                :model-value="autoUpdateEnabled"
                @update:model-value="setAutoUpdateEnabled"
              />
            </div>
          </div>

          <div class="overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
            <div class="flex flex-col gap-4 px-4 py-4">
              <div class="flex items-start justify-between gap-4">
                <div class="min-w-0">
                  <p class="text-sm font-medium text-highlighted">Version</p>
                  <p class="text-xs text-muted">{{ versionLabel }}</p>
                </div>
                <UButton
                  label="Check now"
                  color="primary"
                  icon="i-lucide-refresh-cw"
                  :loading="status === 'checking' || status === 'downloading'"
                  :disabled="status === 'checking' || status === 'downloading'"
                  @click="checkForUpdate('manual')"
                />
              </div>

              <p class="text-sm" :class="status === 'error' ? 'text-error' : 'text-muted'">
                {{ updaterStatusLabel }}
              </p>

              <UProgress
                v-if="status === 'downloading'"
                :model-value="downloadPercent"
                :max="100"
                size="sm"
              />

              <div v-if="status === 'ready'" class="flex justify-end">
                <UButton
                  label="Restart to update"
                  color="primary"
                  icon="i-lucide-rotate-cw"
                  @click="applyUpdateAndRelaunch"
                />
              </div>
            </div>
          </div>
        </section>

        <section v-else-if="currentSection === 'licenses'">
          <LicensePeoplePreference />
        </section>

        <section v-else-if="currentSection === 'radios'">
          <SavedRadiosPreference />
        </section>

        <section v-else-if="currentSection === 'backups'">
          <RadioImageBackupsPreference />
        </section>

        <section v-else-if="currentSection === 'channels'" class="flex flex-col gap-4">
          <DistanceUnitPreference />
          <PredefinedChannelGroupsPreference />
        </section>

        <section v-else-if="currentSection === 'drivers'">
          <RadioModulesPreference />
        </section>

        <section v-else-if="currentSection === 'stations'" class="flex flex-col gap-4">
          <RadioStationPreference />
        </section>

        <section v-else-if="currentSection === 'serial'" class="flex flex-col gap-4">
          <div class="overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
            <div class="flex items-center justify-between gap-4 px-4 py-3">
              <div class="min-w-0">
                <p class="text-sm font-medium text-highlighted">Hide common system ports</p>
                <p class="text-xs text-muted">
                  Skip Bluetooth Incoming, debug-console, and wlan-debug in Read, Write, and Sniffer. Programming cables stay in the list.
                </p>
              </div>
              <USwitch
                :model-value="filterCommonPorts"
                aria-label="Hide common system ports"
                @update:model-value="setFilterCommonPorts"
              />
            </div>
          </div>

          <div class="overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
            <div class="flex flex-col gap-3 px-4 py-4">
              <UFormField
                label="Hide named ports"
                description="Enter device names to omit from serial-port lists, for example BryansHeadphones. Press Return after each name."
                class="w-full"
              >
                <UInputTags
                  v-model="excludedPortNames"
                  placeholder="BryansHeadphones"
                  add-on-blur
                  add-on-tab
                  class="w-full"
                />
              </UFormField>
            </div>
          </div>

          <SerialPortNamesPreference v-model="portAliases" />
        </section>

        <section v-else-if="currentSection === 'developer'" class="flex flex-col gap-4">
          <div class="overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
            <div class="flex items-center justify-between gap-4 px-4 py-3">
              <div class="min-w-0">
                <p class="text-sm font-medium text-highlighted">Driver development</p>
                <p class="text-xs text-muted">
                  Show the main Driver tab and module editor for authoring radio protocols. Off by default.
                </p>
              </div>
              <ClientOnly>
                <USwitch
                  :model-value="developerPanels.driverDevelopment"
                  aria-label="Driver development"
                  @update:model-value="(on) => setDeveloperPanel('driverDevelopment', on)"
                />
                <template #fallback>
                  <div class="h-5 w-9 rounded-full bg-elevated" />
                </template>
              </ClientOnly>
            </div>
          </div>

          <div class="overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
            <div class="flex items-center justify-between gap-4 px-4 py-3">
              <div class="min-w-0">
                <UFormField
                  label="Show debug tabs"
                  description="Show Control and Debug sub-tabs on CAT and the Driver editor. Off hides the bar; serial capture still runs in the background."
                  class="w-full"
                  :ui="{ container: 'hidden' }"
                />
              </div>
              <ClientOnly>
                <USwitch
                  :model-value="developerPanels.showDebugTabs"
                  aria-label="Show debug tabs"
                  @update:model-value="(on) => setDeveloperPanel('showDebugTabs', on)"
                />
                <template #fallback>
                  <div class="h-5 w-9 rounded-full bg-elevated" />
                </template>
              </ClientOnly>
            </div>
          </div>

          <div class="overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
            <div class="flex items-center justify-between gap-4 px-4 py-3">
              <div class="min-w-0">
                <p class="text-sm font-medium text-highlighted">Radio Driver tab</p>
                <p class="text-xs text-muted">
                  Show the Driver tab on each radio card, including guided menu capture. For driver authors, not typical programming.
                </p>
              </div>
              <ClientOnly>
                <USwitch
                  :model-value="developerPanels.radioDriver"
                  aria-label="Radio Driver tab"
                  @update:model-value="(on) => setDeveloperPanel('radioDriver', on)"
                />
                <template #fallback>
                  <div class="h-5 w-9 rounded-full bg-elevated" />
                </template>
              </ClientOnly>
            </div>
          </div>

          <div class="overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
            <div class="flex items-center justify-between gap-4 px-4 py-3">
              <div class="min-w-0">
                <p class="text-sm font-medium text-highlighted">Radio Hex Dump tab</p>
                <p class="text-xs text-muted">Show the Hex Dump pill on each radio card’s Debug tab (requires Radio Debug tab).</p>
              </div>
              <ClientOnly>
                <USwitch
                  :model-value="developerPanels.radioHex"
                  aria-label="Radio Hex Dump tab"
                  @update:model-value="(on) => setDeveloperPanel('radioHex', on)"
                />
                <template #fallback>
                  <div class="h-5 w-9 rounded-full bg-elevated" />
                </template>
              </ClientOnly>
            </div>
          </div>

          <div class="overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
            <div class="flex items-center justify-between gap-4 px-4 py-3">
              <div class="min-w-0">
                <p class="text-sm font-medium text-highlighted">Radio Debug tab</p>
                <p class="text-xs text-muted">Show clone serial traffic and Save serial log on each radio card.</p>
              </div>
              <ClientOnly>
                <USwitch
                  :model-value="developerPanels.radioDebug"
                  aria-label="Radio Debug tab"
                  @update:model-value="(on) => setDeveloperPanel('radioDebug', on)"
                />
                <template #fallback>
                  <div class="h-5 w-9 rounded-full bg-elevated" />
                </template>
              </ClientOnly>
            </div>
          </div>

          <div class="overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
            <div class="flex items-center justify-between gap-4 px-4 py-3">
              <div class="min-w-0">
                <p class="text-sm font-medium text-highlighted">Sniffer tab</p>
                <p class="text-xs text-muted">Show the top-level Sniffer tab for capture. Program settings stay under Preferences → Sniffer.</p>
              </div>
              <ClientOnly>
                <USwitch
                  :model-value="developerPanels.snifferTab"
                  aria-label="Sniffer tab"
                  @update:model-value="(on) => setDeveloperPanel('snifferTab', on)"
                />
                <template #fallback>
                  <div class="h-5 w-9 rounded-full bg-elevated" />
                </template>
              </ClientOnly>
            </div>
          </div>

          <div class="overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
            <div class="flex items-center justify-between gap-4 px-4 py-3">
              <div class="min-w-0">
                <p class="text-sm font-medium text-highlighted">Raw log</p>
                <p class="text-xs text-muted">
                  Show serial reply, byte counters, and decoded lines on the APRS tab. Off by default. Lines keep recording while this is off.
                </p>
              </div>
              <ClientOnly>
                <USwitch
                  :model-value="developerPanels.aprsRawLog"
                  aria-label="Raw log"
                  @update:model-value="(on) => setDeveloperPanel('aprsRawLog', on)"
                />
                <template #fallback>
                  <div class="h-5 w-9 rounded-full bg-elevated" />
                </template>
              </ClientOnly>
            </div>
          </div>
        </section>

        <section v-else-if="currentSection === 'sniffer'" class="flex flex-col gap-4">
          <div class="overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
            <div class="flex flex-col gap-4 px-4 py-4">
              <div class="min-w-0">
                <p class="text-sm font-medium text-highlighted">Sniffer program</p>
                <p class="text-xs text-muted">
                  Choose where the sniffer runs. Use the top-level Sniffer tab only for capture (start/stop the bridge).
                </p>
              </div>

              <UFormField label="Sniffer runs on" class="w-full">
                <USelect
                  :model-value="snifferRunsOnInput"
                  :items="snifferRunsOnItems"
                  value-key="value"
                  class="w-full"
                  @update:model-value="onSnifferRunsOnChange"
                />
              </UFormField>

              <UAlert
                v-if="!isDesktopSnifferSsh"
                color="neutral"
                variant="subtle"
                icon="i-lucide-monitor"
                title="Desktop app required"
                description="Install and version checks run only in the packaged Tauri app, where the bundled sniffer binary is available."
              />

              <template v-if="snifferRunsOnInput === 'this-computer'">
                <UFormField label="Install directory" class="w-full">
                  <UInput
                    v-model="snifferInstallDirectoryInput"
                    placeholder="~/ham-radio-sniffer"
                    class="w-full"
                  />
                </UFormField>

                <UFormField label="HTTP port" description="Loopback port for the local sniffer API." class="w-full sm:max-w-[8rem]">
                  <UInput v-model.number="snifferPortInput" type="number" min="1" class="w-full" />
                </UFormField>
              </template>

              <template v-else>
                <p class="text-xs text-muted">
                  Include a username when SSH needs one, for example pi@192.168.1.10. The Sniffer tab uses this host over HTTP.
                </p>
                <div class="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_8rem_8rem]">
                  <UFormField label="Host" class="w-full">
                    <UInput v-model="snifferHostInput" placeholder="192.168.1.10" class="w-full" />
                  </UFormField>
                  <UFormField label="Port" description="Sniffer HTTP" class="w-full">
                    <UInput v-model.number="snifferPortInput" type="number" min="1" class="w-full" />
                  </UFormField>
                  <UFormField label="SSH port" description="Default 22" class="w-full">
                    <UInput
                      v-model.number="snifferSshPortInput"
                      type="number"
                      min="1"
                      max="65535"
                      class="w-full"
                    />
                  </UFormField>
                </div>
                <UFormField label="Install directory" class="w-full">
                  <UInput v-model="snifferInstallDirectoryInput" placeholder="~/ham-radio-sniffer" class="w-full" />
                </UFormField>
                <UFormField label="Start command" class="w-full">
                  <UInput v-model="snifferStartCommandInput" placeholder="./ham-radio-sniffer" class="w-full" />
                </UFormField>
              </template>

              <p v-if="snifferSettingsError" class="text-xs text-error">{{ snifferSettingsError }}</p>

              <UAlert
                v-if="snifferInstalledBelowCaptureMinimum"
                color="warning"
                variant="subtle"
                icon="i-lucide-triangle-alert"
                title="Sniffer update required for local capture"
                :description="`Installed sniffer ${remoteHostCheck?.installedVersion ?? 'unknown'} is older than ${SNIFFER_MIN_CAPTURE_VERSION}. Run Install to copy ${remoteHostCheck?.expectedVersion ?? 'the bundled binary'}.`"
              />

              <UAlert
                v-else-if="snifferBundledNewerThanInstall"
                color="warning"
                variant="subtle"
                icon="i-lucide-upload"
                title="Update available"
                :description="`Installed ${remoteHostCheck?.installedVersion ?? 'sniffer'}; this app ships ${remoteHostCheck?.expectedVersion ?? 'a newer binary'}. Run Install to update.`"
              />

              <div class="rounded-lg bg-muted px-3 py-3">
                <div class="flex flex-wrap items-center gap-2">
                  <p class="text-xs font-medium text-highlighted">Status</p>
                  <UBadge :color="remoteHostBadgeColor" variant="subtle" size="sm">
                    {{ remoteHostLabel }}
                  </UBadge>
                  <UBadge :color="remoteInstallBadgeColor" variant="subtle" size="sm">
                    {{ remoteInstallLabel }}
                  </UBadge>
                  <UBadge v-if="remoteSnifferRunning" color="success" variant="subtle" size="sm">Running</UBadge>
                  <UBadge v-else color="neutral" variant="subtle" size="sm">Not running</UBadge>
                </div>
                <p class="mt-2 text-xs text-muted">{{ remoteStatusSummary }}</p>
              </div>

              <div class="flex flex-wrap items-center gap-2">
                <UButton
                  label="Install"
                  color="neutral"
                  variant="outline"
                  size="sm"
                  icon="i-lucide-upload"
                  :loading="snifferSshBusy === 'install'"
                  :disabled="!canRunSnifferActions || snifferSshBusy !== undefined"
                  @click="onInstallRemoteSniffer"
                />
                <UButton
                  v-if="snifferRunsOnInput === 'this-computer'"
                  label="Open process log"
                  color="neutral"
                  variant="ghost"
                  size="sm"
                  icon="i-lucide-scroll-text"
                  :disabled="!canRunSnifferActions"
                  @click="openSnifferProcessLog"
                />
                <template v-else>
                  <span class="text-sm font-medium text-highlighted">Start on remote host</span>
                  <USwitch
                    size="sm"
                    aria-label="Start sniffer on remote host"
                    :model-value="remoteSnifferRunning"
                    :disabled="remoteSnifferToggleDisabled"
                    :loading="snifferSshBusy === 'start' || snifferSshBusy === 'stop'"
                    @update:model-value="onToggleRemoteSniffer"
                  />
                </template>
              </div>

              <UAlert
                v-if="snifferSshStatusLabel"
                :color="snifferSshError ? 'error' : 'success'"
                variant="subtle"
                :icon="snifferSshError ? 'i-lucide-circle-alert' : 'i-lucide-circle-check'"
                :title="snifferSshError ? 'Action failed' : 'Action succeeded'"
              >
                <template #description>
                  <p class="whitespace-pre-wrap break-words text-xs">{{ snifferSshStatusLabel }}</p>
                </template>
              </UAlert>
              <ul v-if="snifferSshCheckMessages.length > 0" class="list-disc space-y-1 pl-5 text-xs text-muted">
                <li v-for="(message, index) in snifferSshCheckMessages" :key="index">{{ message }}</li>
              </ul>
            </div>
          </div>
        </section>
        </div>
      </div>
    </div>
  </div>

</template>

<script setup lang="ts">
import { readSerialPortSettings, writeSerialPortSettings } from '~/utils/serial-port-settings';
import { openExternalPath } from '~/utils/open-local-path';
import { joinSnifferInstallPath } from '~/utils/sniffer-local';
import {
  applySnifferRunsOn,
  parseSnifferSettings,
  readSnifferSettings,
  snifferRunsOnFromSettings,
  snifferSettingsForManagementCheck,
  snifferSshPortError,
  type SnifferRunsOn,
  snifferSshTarget,
  writeSnifferSettings,
} from '~/utils/sniffer-settings';
import { SNIFFER_MIN_CAPTURE_VERSION, snifferMeetsMinimumVersion } from '~/utils/sniffer-version';
import {
  checkRemoteSnifferHost,
  installRemoteSniffer,
  remoteSnifferStatus,
  startRemoteSniffer,
  stopRemoteSniffer,
} from '~/utils/sniffer-remote';
import type { RemoteSnifferCheckResult } from '~/utils/sniffer-ssh';
import {
  remoteSnifferInstallBadgeColor,
  remoteSnifferInstallLabel,
} from '~/utils/sniffer-ssh';
import { APP_NAME } from '~/utils/app-name';
import { onboardingHomeIsDone, showOnboardingPreferencesEntry } from '~/utils/onboarding';
import { isTauriRuntime } from '~/utils/radio-memory-file-io';
import { landingFixtureEnabled } from '~/utils/landing-fixture-guard';
const { customMapStyleUrl, setCustomMapStyleUrl, showMenuNumbers, setShowMenuNumbers } = useAppearanceSettings();
const { panels: developerPanels, setPanel: setDeveloperPanel } = useDeveloperPanels();
const { persisted, reopen: reopenOnboarding } = useOnboarding();
const { directory } = useOperatorLicense();
const { stations } = useStationAntennas();
const { radios } = useSavedRadios();

const customMapStyleUrlInput = ref(customMapStyleUrl.value ?? '');

watch(customMapStyleUrl, (url) => {
  customMapStyleUrlInput.value = url ?? '';
});

function commitCustomMapStyleUrl(): void {
  setCustomMapStyleUrl(customMapStyleUrlInput.value);
  customMapStyleUrlInput.value = customMapStyleUrl.value ?? '';
}

useHead({
  title: 'Preferences',
});

type PreferenceSection =
  | 'appearance'
  | 'updates'
  | 'licenses'
  | 'radios'
  | 'backups'
  | 'channels'
  | 'drivers'
  | 'stations'
  | 'serial'
  | 'developer'
  | 'sniffer';

const sections = [
  {
    id: 'appearance' as const,
    label: 'Appearance',
    icon: 'i-lucide-palette',
    tileClass: 'bg-indigo-500',
  },
  {
    id: 'updates' as const,
    label: 'Updates',
    icon: 'i-lucide-refresh-cw',
    tileClass: 'bg-sky-500',
  },
  {
    id: 'licenses' as const,
    label: 'Licenses',
    icon: 'i-lucide-id-card',
    tileClass: 'bg-amber-500',
  },
  {
    id: 'radios' as const,
    label: 'Radios',
    icon: 'i-lucide-radio',
    tileClass: 'bg-emerald-500',
  },
  {
    id: 'backups' as const,
    label: 'Backups',
    icon: 'i-lucide-archive',
    tileClass: 'bg-rose-500',
  },
  {
    id: 'channels' as const,
    label: 'Channels',
    icon: 'i-lucide-library',
    tileClass: 'bg-blue-600',
  },
  {
    id: 'drivers' as const,
    label: 'Drivers',
    icon: 'i-lucide-cpu',
    tileClass: 'bg-cyan-600',
  },
  {
    id: 'stations' as const,
    label: 'Stations',
    icon: 'i-lucide-map-pin',
    tileClass: 'bg-teal-500',
  },
  {
    id: 'serial' as const,
    label: 'Serial ports',
    icon: 'i-lucide-usb',
    tileClass: 'bg-orange-500',
  },
  {
    id: 'developer' as const,
    label: 'Developer',
    icon: 'i-lucide-wrench',
    tileClass: 'bg-zinc-600',
  },
  {
    id: 'sniffer' as const,
    label: 'Sniffer',
    icon: 'i-lucide-audio-lines',
    tileClass: 'bg-violet-500',
  },
];

const route = useRoute();
const router = useRouter();
const landingFixtureActive = computed(() => landingFixtureEnabled(import.meta.dev, route.query.fixture));

const showSetupGuide = computed(() => {
  if (landingFixtureActive.value) {
    return false;
  }

  return showOnboardingPreferencesEntry({
    status: persisted.value?.status,
    hasOperator: directory.value.people.length > 0 || directory.value.licenses.length > 0,
    hasHome: onboardingHomeIsDone(stations.value),
    hasSavedRadio: radios.value.length > 0,
  });
});
const {
  status,
  autoUpdateEnabled,
  currentVersion,
  availableVersion,
  downloadPercent,
  lastError,
  lastCheckAt,
  isPackagedDesktopApp,
  checkForUpdate,
  applyUpdateAndRelaunch,
  setAutoUpdateEnabled,
} = useAppUpdater();
const initialSerialPortSettings = readSerialPortSettings();
const filterCommonPorts = ref(initialSerialPortSettings.filterCommonPorts);
const excludedPortNames = ref([...initialSerialPortSettings.excludedPortNames]);
const portAliases = ref(initialSerialPortSettings.portAliases.map((alias) => ({ ...alias })));
const initialSnifferSettings = readSnifferSettings();
const snifferRunsOnInput = ref<SnifferRunsOn>(snifferRunsOnFromSettings(initialSnifferSettings));
const snifferRunsOnItems = [
  { label: 'This computer', value: 'this-computer' as const },
  { label: 'Another computer over SSH', value: 'another-computer' as const },
];
const snifferHostInput = ref(initialSnifferSettings.host);
const snifferPortInput = ref(initialSnifferSettings.port);
const snifferInstallDirectoryInput = ref(initialSnifferSettings.installDirectory);
const snifferStartCommandInput = ref(initialSnifferSettings.startCommand);
const snifferSshPortInput = ref(initialSnifferSettings.sshPort);
const snifferSshEnabledInput = ref(initialSnifferSettings.sshEnabled);
const snifferSettingsError = ref('');
const snifferSshBusy = ref<'install' | 'start' | 'stop'>();
const snifferSshStatusLabel = ref('');
const snifferSshError = ref(false);
const snifferSshCheckMessages = ref<string[]>([]);
const remoteHostCheck = ref<RemoteSnifferCheckResult>();
const remoteSnifferRunning = ref(false);
const snifferProbeBusy = ref(false);

const SNIFFER_AUTOSAVE_MS = 300;
const SNIFFER_PROBE_MS = 700;
const SNIFFER_STATUS_POLL_MS = 8000;
let snifferAutosaveTimer: ReturnType<typeof setTimeout> | undefined;
let snifferProbeTimer: ReturnType<typeof setTimeout> | undefined;
let snifferStatusPollTimer: ReturnType<typeof setInterval> | undefined;
let snifferProbeSeq = 0;
let applyingSnifferSettings = false;

const isDesktopSnifferSsh = computed(() => isTauriRuntime());

const canRunSnifferActions = computed(() => {
  if (!isDesktopSnifferSsh.value || snifferInstallDirectoryInput.value.trim().length === 0) {
    return false;
  }

  if (snifferRunsOnInput.value === 'this-computer') {
    return true;
  }

  if (snifferSshPortError(snifferSshPortInput.value) !== undefined) {
    return false;
  }

  const target = snifferSshTarget(draftSnifferSettings());
  return Boolean(target && target.sshHost.length > 0);
});

const snifferInstalledBelowCaptureMinimum = computed(() => {
  if (snifferRunsOnInput.value !== 'this-computer' || !remoteHostCheck.value?.installedVersion) {
    return false;
  }

  return !snifferMeetsMinimumVersion(remoteHostCheck.value.installedVersion, SNIFFER_MIN_CAPTURE_VERSION);
});

const snifferBundledNewerThanInstall = computed(() => {
  if (!remoteHostCheck.value?.buildPresent || remoteHostCheck.value.versionMatch !== false) {
    return false;
  }

  return !snifferInstalledBelowCaptureMinimum.value;
});

const remoteHostLabel = computed(() => {
  if (!remoteHostCheck.value) {
    return snifferProbeBusy.value ? 'Checking' : 'Host unknown';
  }

  return remoteHostCheck.value.ok ? 'Host ready' : 'Host not ready';
});

const remoteHostBadgeColor = computed(() => {
  if (!remoteHostCheck.value) {
    return 'neutral';
  }

  return remoteHostCheck.value.ok ? 'success' : 'error';
});

const remoteInstallLabel = computed(() => {
  if (!remoteHostCheck.value) {
    return snifferProbeBusy.value ? 'Checking' : 'Install unknown';
  }

  return remoteSnifferInstallLabel(remoteHostCheck.value);
});

const remoteInstallBadgeColor = computed(() => {
  if (!remoteHostCheck.value) {
    return 'neutral';
  }

  return remoteSnifferInstallBadgeColor(remoteHostCheck.value);
});

const remoteSnifferReadyToStart = computed(() => {
  return Boolean(remoteHostCheck.value?.sourcesPresent && remoteHostCheck.value?.buildPresent);
});

const remoteSnifferToggleDisabled = computed(() => {
  if (!isDesktopSnifferSsh.value || snifferSshBusy.value !== undefined) {
    return true;
  }

  if (remoteSnifferRunning.value) {
    return false;
  }

  return !canRunSnifferActions.value || !remoteSnifferReadyToStart.value;
});

const remoteStatusSummary = computed(() => {
  if (!canRunSnifferActions.value) {
    return snifferRunsOnInput.value === 'this-computer'
      ? 'Set an install directory to check status.'
      : 'Set a host, port, and install directory to check status.';
  }

  if (snifferSshBusy.value === 'install') {
    return 'Copying the sniffer binary.';
  }

  if (snifferSshBusy.value === 'start') {
    return 'Starting the sniffer…';
  }

  if (snifferSshBusy.value === 'stop') {
    return 'Stopping the sniffer…';
  }

  if (!remoteHostCheck.value) {
    return snifferProbeBusy.value
      ? 'Checking whether the sniffer is installed and running…'
      : 'Waiting to check whether the sniffer is installed and running.';
  }

  if (snifferRunsOnInput.value === 'this-computer') {
    if (remoteSnifferRunning.value) {
      return `Sniffer is running on this computer (port ${snifferPortInput.value}). The Sniffer tab will reuse it or restart it when you start capture.`;
    }

    if (remoteHostCheck.value.sourcesPresent && remoteHostCheck.value.buildPresent) {
      return 'Sniffer is installed. The Sniffer tab starts it automatically when you start capture.';
    }

    if (remoteHostCheck.value.ok) {
      return 'Install directory is ready. Run Install, then start capture on the Sniffer tab.';
    }

    return 'Fix the issues listed below, then run Install before capture.';
  }

  if (remoteSnifferRunning.value) {
    return 'Sniffer is running on the remote host. The Sniffer tab bridges through the HTTP API.';
  }

  if (remoteHostCheck.value.sourcesPresent && remoteHostCheck.value.buildPresent && remoteHostCheck.value.versionMatch === false) {
    const installed = remoteHostCheck.value.installedVersion ?? 'unknown';
    const expected = remoteHostCheck.value.expectedVersion ?? 'the bundled copy';
    return `Sniffer ${installed} is installed; this app ships ${expected}. Run Install to update.`;
  }

  if (remoteHostCheck.value.sourcesPresent && remoteHostCheck.value.buildPresent) {
    return remoteHostCheck.value.installedVersion
      ? `Sniffer ${remoteHostCheck.value.installedVersion} is installed. Turn on Start on remote host when you are ready.`
      : 'Sniffer is installed. Turn on Start on remote host when you are ready.';
  }

  if (remoteHostCheck.value.sourcesPresent) {
    return 'The sniffer binary is present but could not be run. Run Install to replace it.';
  }

  if (remoteHostCheck.value.ok) {
    return 'The install directory is ready. Run Install to copy the sniffer binary.';
  }

  return 'Fix the issues listed below before installing.';
});

function draftSnifferSettings() {
  const partial = parseSnifferSettings(
    JSON.stringify({
      host: snifferHostInput.value,
      port: snifferPortInput.value,
      installDirectory: snifferInstallDirectoryInput.value,
      startCommand: snifferStartCommandInput.value,
      sshEnabled: snifferSshEnabledInput.value,
      sshPort: snifferSshPortInput.value,
      captureMode: snifferRunsOnInput.value === 'this-computer' ? 'local' : 'remote',
    }),
  );

  return applySnifferRunsOn(partial, snifferRunsOnInput.value);
}

function onSnifferRunsOnChange(value: SnifferRunsOn): void {
  snifferRunsOnInput.value = value;
  snifferSshEnabledInput.value = value === 'another-computer';
  scheduleSnifferAutosave();
  scheduleSnifferProbe(0);
}

async function openSnifferProcessLog(): Promise<void> {
  if (!isDesktopSnifferSsh.value) {
    return;
  }

  try {
    const { invoke } = await import('@tauri-apps/api/core');
    const installDir = await invoke<string>('expand_user_path', {
      path: snifferInstallDirectoryInput.value.trim() || '~/ham-radio-sniffer',
    });
    await openExternalPath(joinSnifferInstallPath(installDir, 'sniffer.log'));
  } catch (error) {
    snifferSshError.value = true;
    snifferSshStatusLabel.value = error instanceof Error ? error.message : String(error);
  }
}

/**
 * Persist sniffer preferences when host and port are valid.
 *
 * Invalid drafts are rejected without writing so a mid-edit value cannot wipe a
 * previously saved origin. Returns whether storage was updated.
 */
function saveSnifferSettings(): boolean {
  const parsed = draftSnifferSettings();
  const enteredPort = snifferPortInput.value;

  if (!Number.isInteger(enteredPort) || enteredPort <= 0) {
    snifferSettingsError.value = 'Enter a valid port (for example 3010).';
    return false;
  }

  if (snifferRunsOnInput.value === 'another-computer') {
    const enteredHost = snifferHostInput.value.trim();
    if (!enteredHost || parsed.host !== enteredHost) {
      snifferSettingsError.value = 'Enter a host and port, for example 192.168.1.10 and 3010';
      return false;
    }

    const sshPortMessage = snifferSshPortError(snifferSshPortInput.value);

    if (sshPortMessage) {
      snifferSettingsError.value = sshPortMessage;
      return false;
    }
  }

  applyingSnifferSettings = true;

  try {
    writeSnifferSettings(parsed);
    snifferHostInput.value = parsed.host;
    snifferPortInput.value = parsed.port;
    snifferInstallDirectoryInput.value = parsed.installDirectory;
    snifferStartCommandInput.value = parsed.startCommand;
    snifferSshPortInput.value = parsed.sshPort;
    snifferSshEnabledInput.value = parsed.sshEnabled;
    snifferRunsOnInput.value = snifferRunsOnFromSettings(parsed);
    snifferSettingsError.value = '';
  } finally {
    applyingSnifferSettings = false;
  }

  return true;
}

function flushSnifferAutosave(): void {
  if (snifferAutosaveTimer) {
    clearTimeout(snifferAutosaveTimer);
    snifferAutosaveTimer = undefined;
  }

  saveSnifferSettings();
}

function scheduleSnifferAutosave(): void {
  if (applyingSnifferSettings) {
    return;
  }

  if (snifferAutosaveTimer) {
    clearTimeout(snifferAutosaveTimer);
  }

  snifferAutosaveTimer = setTimeout(() => {
    snifferAutosaveTimer = undefined;
    saveSnifferSettings();
  }, SNIFFER_AUTOSAVE_MS);
}

watch(
  [
    snifferHostInput,
    snifferPortInput,
    snifferInstallDirectoryInput,
    snifferStartCommandInput,
    snifferSshPortInput,
    snifferSshEnabledInput,
  ],
  () => {
    scheduleSnifferAutosave();

    if (!applyingSnifferSettings) {
      scheduleSnifferProbe();
    }
  },
);

onBeforeUnmount(() => {
  flushSnifferAutosave();
  stopSnifferStatusPoll();
  snifferProbeSeq += 1;
  if (snifferProbeTimer) {
    clearTimeout(snifferProbeTimer);
    snifferProbeTimer = undefined;
  }
});

function remoteActionError(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

function applyHostCheck(result: RemoteSnifferCheckResult): void {
  remoteHostCheck.value = result;
  snifferSshCheckMessages.value = result.messages;
}

function clearSnifferProbeState(): void {
  remoteHostCheck.value = undefined;
  remoteSnifferRunning.value = false;
  snifferSshCheckMessages.value = [];
  snifferProbeBusy.value = false;
}

function stopSnifferStatusPoll(): void {
  if (snifferStatusPollTimer) {
    clearInterval(snifferStatusPollTimer);
    snifferStatusPollTimer = undefined;
  }
}

function startSnifferStatusPoll(): void {
  stopSnifferStatusPoll();

  if (!isDesktopSnifferSsh.value) {
    return;
  }

  snifferStatusPollTimer = setInterval(() => {
    void refreshRemoteSnifferStatus();
  }, SNIFFER_STATUS_POLL_MS);
}

async function refreshRemoteSnifferStatus(): Promise<void> {
  if (!canRunSnifferActions.value || currentSection.value !== 'sniffer') {
    remoteSnifferRunning.value = false;
    return;
  }

  if (snifferSshBusy.value === 'start' || snifferSshBusy.value === 'stop') {
    return;
  }

  try {
    const status = await remoteSnifferStatus(snifferSettingsForManagementCheck(draftSnifferSettings()));
    remoteSnifferRunning.value = status.running;
  } catch {
    remoteSnifferRunning.value = false;
  }
}

async function probeSnifferHost(): Promise<void> {
  if (currentSection.value !== 'sniffer' || !isDesktopSnifferSsh.value) {
    return;
  }

  if (!canRunSnifferActions.value) {
    clearSnifferProbeState();
    return;
  }

  if (snifferSshBusy.value !== undefined) {
    return;
  }

  const seq = ++snifferProbeSeq;
  snifferProbeBusy.value = true;

  try {
    const settings = snifferSettingsForManagementCheck(draftSnifferSettings());
    const [check, status] = await Promise.all([
      checkRemoteSnifferHost(settings),
      remoteSnifferStatus(settings).catch(() => ({ running: false })),
    ]);

    if (seq !== snifferProbeSeq) {
      return;
    }

    applyHostCheck(check);
    remoteSnifferRunning.value = status.running;
  } catch (error) {
    if (seq !== snifferProbeSeq) {
      return;
    }

    remoteHostCheck.value = undefined;
    remoteSnifferRunning.value = false;
    snifferSshCheckMessages.value = [remoteActionError(error)];
  } finally {
    if (seq === snifferProbeSeq) {
      snifferProbeBusy.value = false;
    }
  }
}

function scheduleSnifferProbe(delayMs = SNIFFER_PROBE_MS): void {
  if (snifferProbeTimer) {
    clearTimeout(snifferProbeTimer);
  }

  snifferProbeSeq += 1;
  snifferProbeTimer = setTimeout(() => {
    snifferProbeTimer = undefined;
    void probeSnifferHost();
  }, delayMs);
}

async function onInstallRemoteSniffer(): Promise<void> {
  flushSnifferAutosave();
  snifferProbeSeq += 1;
  snifferSshBusy.value = 'install';
  snifferSshError.value = false;
  snifferSshStatusLabel.value = 'Uploading and building on the remote host…';

  try {
    const result = await installRemoteSniffer(snifferSettingsForManagementCheck(draftSnifferSettings()));
    snifferSshError.value = !result.ok;
    snifferSshStatusLabel.value = result.message;

    const check = await checkRemoteSnifferHost(snifferSettingsForManagementCheck(draftSnifferSettings()));
    applyHostCheck(check);
    await refreshRemoteSnifferStatus();
  } catch (error) {
    snifferSshError.value = true;
    snifferSshStatusLabel.value = remoteActionError(error);
  } finally {
    snifferSshBusy.value = undefined;
  }
}

async function onStartRemoteSniffer(): Promise<void> {
  flushSnifferAutosave();
  snifferProbeSeq += 1;
  snifferSshBusy.value = 'start';
  snifferSshError.value = false;
  snifferSshStatusLabel.value = '';

  try {
    const result = await startRemoteSniffer(snifferSettingsForManagementCheck(draftSnifferSettings()));
    snifferSshError.value = !result.ok;
    snifferSshStatusLabel.value = result.message;
    await refreshRemoteSnifferStatus();
  } catch (error) {
    snifferSshError.value = true;
    snifferSshStatusLabel.value = remoteActionError(error);
    await refreshRemoteSnifferStatus();
  } finally {
    snifferSshBusy.value = undefined;
  }
}

async function onStopRemoteSniffer(): Promise<void> {
  snifferProbeSeq += 1;
  snifferSshBusy.value = 'stop';
  snifferSshError.value = false;
  snifferSshStatusLabel.value = '';

  try {
    const result = await stopRemoteSniffer(snifferSettingsForManagementCheck(draftSnifferSettings()));
    snifferSshError.value = !result.ok;
    snifferSshStatusLabel.value = result.message;
    await refreshRemoteSnifferStatus();
  } catch (error) {
    snifferSshError.value = true;
    snifferSshStatusLabel.value = remoteActionError(error);
    await refreshRemoteSnifferStatus();
  } finally {
    snifferSshBusy.value = undefined;
  }
}

async function onToggleRemoteSniffer(enabled: boolean): Promise<void> {
  if (enabled === remoteSnifferRunning.value) {
    return;
  }

  if (enabled) {
    if (!remoteSnifferReadyToStart.value) {
      return;
    }

    await onStartRemoteSniffer();
    return;
  }

  await onStopRemoteSniffer();
}

const currentSection = computed<PreferenceSection>(() => {
  const value = route.query.section;
  const section = Array.isArray(value) ? value[0] : value;

  if (section === 'stations' || section === 'antennas') {
    return 'stations';
  }

  if (
    section === 'licenses' ||
    section === 'radios' ||
    section === 'backups' ||
    section === 'channels' ||
    section === 'drivers' ||
    section === 'serial' ||
    section === 'updates' ||
    section === 'developer' ||
    section === 'sniffer'
  ) {
    return section;
  }

  return 'appearance';
});

const activeSection = computed(() => {
  return sections.find((section) => section.id === currentSection.value) ?? sections[0];
});

function persistSerialPortSettings(): void {
  // Write storage only. Replacing `excludedPortNames` with a newly normalized
  // array retriggers Reka UI TagsInput's deep v-model and freezes the app
  // after the names have already been saved.
  writeSerialPortSettings({
    filterCommonPorts: filterCommonPorts.value,
    excludedPortNames: excludedPortNames.value,
    portAliases: portAliases.value,
  });
}

function setFilterCommonPorts(enabled: boolean): void {
  filterCommonPorts.value = enabled;
  persistSerialPortSettings();
}

watch(
  [excludedPortNames, portAliases],
  () => {
    persistSerialPortSettings();
  },
  { deep: true },
);

function selectSection(section: PreferenceSection): void {
  if (section === 'appearance') {
    void router.replace({ path: '/preferences' });
    return;
  }

  void router.replace({ path: '/preferences', query: { section } });
}

const versionLabel = computed(() => {
  if (currentVersion.value) {
    return `${APP_NAME} ${currentVersion.value}`;
  }

  return 'Version is shown in packaged desktop builds.';
});

const updaterStatusLabel = computed(() => {
  if (status.value === 'checking') {
    return 'Checking for updates…';
  }

  if (status.value === 'downloading') {
    return `Downloading update… ${downloadPercent.value}%`;
  }

  if (status.value === 'ready' && availableVersion.value) {
    return `Version ${availableVersion.value} is downloaded. Restart to finish installing.`;
  }

  if (status.value === 'error') {
    return lastError.value ?? 'Update check failed.';
  }

  if (!isPackagedDesktopApp()) {
    return 'Automatic updates run in packaged desktop builds.';
  }

  if (lastCheckAt.value) {
    return `Last checked ${new Date(lastCheckAt.value).toLocaleString()}.`;
  }

  return 'Not checked yet.';
});

watch(
  currentSection,
  (section) => {
    if (section === 'sniffer') {
      scheduleSnifferProbe(0);
      startSnifferStatusPoll();
      return;
    }

    stopSnifferStatusPoll();
  },
  { immediate: true },
);
</script>
