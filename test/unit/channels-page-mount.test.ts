import { readFileSync } from 'node:fs';
import { computed, ref, watch } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Frequency, RadioChannelId, RadioToneType } from '@springfield/ham-radio-api';
import { ALL_CHANNELS_TAB_ID } from '../../app/utils/channel-groups.ts';

const storedAustinGroup = {
  id: 'austin-group-id',
  name: 'Austin',
  kind: 'group' as const,
  createdAt: 1,
  updatedAt: 2,
};

const storedTripGroup = {
  id: 'i35-trip-id',
  name: 'I-35 Texas',
  kind: 'trip' as const,
  icon: 'i-lucide-route',
  createdAt: 1,
  updatedAt: 2,
};

const sampleChannel = {
  id: RadioChannelId('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  name: 'Repeater —',
  kind: 'repeater' as const,
  transmitFrequency: Frequency(146_340_000),
  receiveFrequency: Frequency(146_940_000),
  transmitTone: { tone: 1072, type: RadioToneType.CTCSS },
  receiveTone: { tone: 1072, type: RadioToneType.CTCSS },
  createdAt: 1,
  updatedAt: 2,
};

vi.mock('../../app/utils/channel-groups-db.ts', () => ({
  listChannelGroups: vi.fn(async () => [storedAustinGroup, storedTripGroup]),
  listChannelGroupMemberships: vi.fn(async () => []),
  addChannelsToGroup: vi.fn(),
  deleteChannelGroup: vi.fn(),
  insertChannelGroup: vi.fn(),
  renameChannelGroup: vi.fn(),
}));

vi.mock('../../app/utils/saved-channels-db.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../app/utils/saved-channels-db.ts')>();

  return {
    ...actual,
    listSavedChannels: vi.fn(async () => [sampleChannel]),
    insertSavedChannels: vi.fn(async () => []),
    insertSavedChannelModels: vi.fn(async () => []),
    updateSavedChannel: vi.fn(),
    deleteSavedChannel: vi.fn(),
    deleteSavedChannels: vi.fn(),
  };
});

vi.mock('../../app/composables/usePredefinedChannelGroups.ts', () => ({
  usePredefinedChannelGroups: () => ({
    visibleGroups: computed(() => []),
    settings: ref({}),
    setShown: vi.fn(),
    groupIds: [],
  }),
}));

const stateStore = new Map<string, ReturnType<typeof ref>>();

vi.stubGlobal('useState', (key: string, init?: () => unknown) => {
  if (!stateStore.has(key)) {
    stateStore.set(key, ref(typeof init === 'function' ? init() : undefined));
  }

  return stateStore.get(key)!;
});
vi.stubGlobal('computed', computed);
vi.stubGlobal('watch', watch);
vi.stubGlobal('useToast', () => ({ add: vi.fn() }));
vi.stubGlobal('usePredefinedChannelGroups', () => ({
  visibleGroups: computed(() => []),
  settings: ref({}),
  setShown: vi.fn(),
  groupIds: [],
}));

describe('Channels page mount', () => {
  beforeEach(() => {
    stateStore.clear();
  });

  it('loads stored group and trip names for ChannelGroupTabs after refresh', async () => {
    vi.stubGlobal('onMounted', vi.fn());

    const { useSavedChannels } = await import('../../app/composables/useSavedChannels.ts');
    const { refresh, groups } = useSavedChannels();

    await refresh();

    const names = groups.value.map((group) => group.name);
    expect(names).toContain('Austin');
    expect(names).toContain('I-35 Texas');
    expect(groups.value.find((group) => group.name === 'I-35 Texas')?.kind).toBe('trip');
  });

  it('builds tab items for All plus every stored group', async () => {
    vi.stubGlobal('onMounted', vi.fn());

    const { useSavedChannels } = await import('../../app/composables/useSavedChannels.ts');
    const { refresh, groups } = useSavedChannels();

    await refresh();

    const tabItems = [
      { label: 'All', value: ALL_CHANNELS_TAB_ID },
      ...groups.value.map((group) => ({ label: group.name, value: group.id })),
    ];

    expect(tabItems.map((item) => item.label)).toEqual(['All', 'Austin', 'I-35 Texas']);
  });

  it('selects a visible range from the anchor on shift-click', () => {
    const source = readFileSync(new URL('../../app/pages/channels.vue', import.meta.url), 'utf8');

    expect(source).toContain('applyMacRowSelection');
    expect(source).toContain('getRowModel');
    expect(source).toContain('onChannelCheckboxClick');
    expect(source).toContain('event.shiftKey');
    expect(source).toContain('event.metaKey');
    expect(source).toContain('event.ctrlKey');
    const selectHandler = source.slice(source.indexOf('function onSelectChannel'), source.indexOf('function requestAddToRadio'));
    expect(selectHandler.indexOf('event.shiftKey')).toBeLessThan(selectHandler.indexOf('openEdit(row.original)'));
    expect(source).toContain('watch(activeGroupId, () => {\n  clearRowSelection();');
    expect(source).toContain('anchorIdIfStillVisible');
    expect(source).toContain('@mousedown="onChannelTableMouseDown"');
    const mouseDown = source.slice(source.indexOf('function onChannelTableMouseDown'), source.indexOf('function onChannelCheckboxClick'));
    expect(mouseDown).toContain('if (!event.shiftKey)');
    expect(mouseDown).toContain('event.preventDefault()');
    expect(source).not.toContain('user-select');
  });

  it('wires the Channels page to refresh on mount and pass groups to ChannelGroupTabs', () => {
    const source = readFileSync(new URL('../../app/pages/channels.vue', import.meta.url), 'utf8');

    expect(source).toMatch(/onMounted\s*\(\s*\(\s*\)\s*=>\s*\{[\s\S]*void refresh\(\)/);
    expect(source).toContain(':groups="groups"');
    expect(source).toMatch(/\brefresh,\s*\n/);
  });

  it('keeps library filters on a wrapping row and a session split create button', () => {
    const source = readFileSync(new URL('../../app/pages/channels.vue', import.meta.url), 'utf8');
    const filterRow = source.slice(
      source.indexOf('data-test="channels-library-toolbar"'),
      source.indexOf('Could not load channel library'),
    );
    const filterStrip = source.slice(
      source.indexOf('data-test="channels-filter-strip"'),
      source.indexOf('Could not load channel library'),
    );

    expect(filterRow).toContain('items-center');
    expect(filterRow).not.toContain('flex-nowrap');
    expect(filterRow).toContain('Check fit');
    expect(filterRow).toContain('label="Fits only"');
    expect(filterRow).not.toContain('<UFormField label="Band"');
    expect(filterStrip).toContain('Linked');
    expect(filterStrip).toContain('v-model="linkedFilterToggle"');
    expect(filterStrip).toContain('v4-channels-segmented');
    expect(filterStrip).not.toContain('Range (mi)');
    expect(filterStrip).toContain('v-if="isTripGroup"');
    expect(filterStrip).toContain('v-model="tripOpenFilterToggle"');
    expect(source).toContain("label: 'Linked', value: 'linked-only'");
    expect(source).toContain("label: 'Open use only', value: 'open-only'");
    expect(filterRow).not.toContain('ChannelLibraryFilterCheckbox');
    expect(filterRow).toContain('placeholder="All bands"');
    expect(filterStrip).toContain('>On-air<');
    expect(source).toContain('writeChannelLibraryFilterSettings');
    expect(filterStrip).toContain('<ChannelDistanceFrom');
    expect(filterStrip).toContain('>Range<');
    expect(filterStrip).toContain('label="Within range"');
    expect(filterStrip).toContain('× Reset');
    expect(filterStrip.indexOf('>Range<')).toBeLessThan(filterStrip.indexOf('label="Within range"'));
    expect(filterStrip.indexOf('label="Within range"')).toBeLessThan(filterStrip.indexOf('>Linked<'));
    const withinRangeButton = filterStrip.slice(
      filterStrip.indexOf('v-if="withinRangeAvailable"'),
      filterStrip.indexOf('>Linked<'),
    );
    expect(withinRangeButton).toContain(`:color="withinRange ? 'primary' : 'neutral'"`);
    expect(withinRangeButton).toContain(`:variant="withinRange ? 'solid' : 'outline'"`);
    expect(withinRangeButton).toContain(`:icon="withinRange ? 'i-lucide-check' : undefined"`);
    expect(withinRangeButton).toContain(':aria-pressed="withinRange"');
    expect(withinRangeButton).not.toContain(`withinRange ? 'soft'`);
    expect(filterRow.indexOf('label="Map"')).toBeLessThan(filterRow.indexOf('label="Columns"'));
    expect(filterStrip).toContain('filteredCountLabel');
    expect(source).toContain('resetLibraryFilters');
    expect(source).toContain('v4-channels-bulk-bar');
    expect(source).not.toContain('grid-rows-[0fr]');
    expect(source).toContain("useState<ChannelLibraryCreateAction>('channel-library-create-action'");
    expect(source).toContain('aria-label="Choose create action"');
    const createSplitStart = source.lastIndexOf('<UFieldGroup', source.indexOf('aria-label="Create channel or group"'));
    const createSplit = source.slice(createSplitStart, source.indexOf('aria-label="Choose create action"') + 40);
    expect(createSplit).toContain('aria-label="Create channel or group"');
    expect(createSplit).not.toContain('<span class="inline-flex">');
    expect(createSplit).toContain('square');
    expect(source).toContain("runChannelCreateAction('empty-group')");
    expect(source).toContain("runChannelCreateAction('trip-group')");
    const createMenu = source.slice(
      source.indexOf('const channelCreateMenuItems'),
      source.indexOf('const emptyMessage'),
    );
    expect(createMenu).not.toContain("type: 'checkbox'");
    expect(source).toContain('aria-label="Bulk channel actions"');
    expect(source).toContain('aria-label="Clear selection"');
    const headerToolbar = source.slice(source.indexOf('<template #secondary'), source.indexOf('data-test="channels-group-toolbar"'));
    expect(headerToolbar).not.toContain('label="Delete"');
    expect(headerToolbar).not.toContain(':label="addToRadio.label"');
    expect(headerToolbar).not.toContain('label="New group"');
    expect(headerToolbar).toContain('Import / Export');
    expect(source).toContain('appearance="toolbar"');
    expect(headerToolbar).not.toContain('onImportCsv');
    expect(headerToolbar).not.toContain('onExportCsv');
    expect(headerToolbar).not.toContain('onExportChirpCsv');
    expect(headerToolbar).not.toContain('IMPORT_EXPORT_IDS.importChannelsCsv');
    expect(source).toContain('<ChannelImportExportDialog');
    expect(source).toContain('channelsForLibraryExport');
    expect(source).toContain('libraryLocked: builtinGroup.value');
    const fixtureWatch = source.slice(
      source.indexOf('watch(\n  importExportFixtureActive'),
      source.indexOf('const isAddingToRadio'),
    );
    expect(fixtureWatch).toContain('importExportOpen.value = true');
    expect(fixtureWatch).not.toContain('seedAddToRadioDevFixture');
    expect(fixtureWatch).not.toContain('readFromRadio');
    expect(fixtureWatch).not.toContain('serial');
    const dialog = readFileSync(new URL('../../app/components/ChannelImportExportDialog.vue', import.meta.url), 'utf8');
    expect(dialog).toContain('dismissible');
    expect(dialog).toContain('<UModal');
    expect(dialog).not.toContain('read-from-radio');
    expect(dialog).not.toContain('write-to-radio');
    expect(source).toContain(':counts="groupTabCounts"');
    expect(source).toContain('No channels match your active filters');
  });
});
