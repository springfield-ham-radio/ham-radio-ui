// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { computed, defineComponent, h, ref, shallowRef, watch, onBeforeUnmount, useTemplateRef } from 'vue';
import { mount, flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SerialPortFinderDialog from '../../app/components/SerialPortFinderDialog.vue';
import { SERIAL_PORT_FINDER_POLL_MS } from '../../app/utils/serial-port-finder.ts';
import { SERIAL_PORT_SETTINGS_STORAGE_KEY } from '../../app/utils/serial-port-settings.ts';

const listSerialPorts = vi.fn();

vi.mock('../../app/utils/serial-port-info.ts', () => ({
  listSerialPorts: () => listSerialPorts(),
}));

vi.mock('../../app/utils/radio-memory-file-io.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../app/utils/radio-memory-file-io.ts')>();

  return {
    ...actual,
    isTauriRuntime: () => true,
  };
});

vi.mock('../../app/utils/sniffer-local-capture.ts', () => ({
  useSnifferLocalCaptureState: () => ({
    vendorPort: ref(undefined),
  }),
}));

vi.mock('../../app/utils/serial-port-settings.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../app/utils/serial-port-settings.ts')>();

  return {
    ...actual,
    readSerialPortSettings: () =>
      actual.parseSerialPortSettings(localStorage.getItem(actual.SERIAL_PORT_SETTINGS_STORAGE_KEY)),
    writeSerialPortSettings: (settings: Parameters<typeof actual.writeSerialPortSettings>[0]) => {
      localStorage.setItem(
        actual.SERIAL_PORT_SETTINGS_STORAGE_KEY,
        actual.serializeSerialPortSettings(settings),
      );
    },
  };
});

describe('SerialPortFinderDialog', () => {
  beforeEach(() => {
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('shallowRef', shallowRef);
    vi.stubGlobal('watch', watch);
    vi.stubGlobal('onBeforeUnmount', onBeforeUnmount);
    vi.stubGlobal('useTemplateRef', useTemplateRef);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(0));
    localStorage.clear();
    listSerialPorts.mockReset();
    listSerialPorts.mockResolvedValue({ paths: [], info: {} });
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  async function clickNext(wrapper: ReturnType<typeof mount>) {
    const next = wrapper.findAll('button').find((button) => button.text().includes('Next'));

    expect(next).toBeDefined();
    await next!.trigger('click');
  }

  const buttonStub = defineComponent({
    props: {
      label: { type: String, default: undefined },
    },
    setup(props, { attrs, slots }) {
      return () =>
        h(
          'button',
          {
            type: 'button',
            onClick: attrs.onClick as (() => void) | undefined,
          },
          slots.default ? slots.default() : props.label,
        );
    },
  });

  function mountDialog(mode: 'picker' | 'preferences' = 'picker') {
    return mount(SerialPortFinderDialog, {
      props: {
        open: true,
        mode,
      },
      global: {
        stubs: {
          UModal: {
            template:
              '<div><slot name="body" /><slot name="footer" :close="() => undefined" /></div>',
          },
          UButton: buttonStub,
          UAlert: {
            props: ['title', 'description'],
            template: '<div class="u-alert"><p>{{ title }}</p><p>{{ description }}</p></div>',
          },
          UFormField: { template: '<div><slot /></div>' },
          UInput: {
            props: ['modelValue'],
            emits: ['update:modelValue'],
            template:
              '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
          },
        },
      },
    });
  }

  it('runs the two-step flow and emits the selected port in picker mode', async () => {
    let calls = 0;

    listSerialPorts.mockImplementation(async () => {
      calls += 1;

      if (calls === 1) {
        return { paths: [], info: {} };
      }

      return { paths: ['COM5'], info: { COM5: { path: 'COM5', kind: 'usb' } } };
    });

    const wrapper = mountDialog('picker');
    await clickNext(wrapper);
    await flushPromises();

    expect(wrapper.text()).toContain('Port detected');

    const usePort = wrapper
      .findAll('button')
      .find((button) => button.text().includes('Use this port'));

    expect(usePort).toBeDefined();
    await usePort!.trigger('click');

    expect(wrapper.emitted('port-selected')).toEqual([['COM5']]);
  });

  it('cleans up polling timers when the dialog closes', async () => {
    listSerialPorts.mockResolvedValue({ paths: [], info: {} });

    const wrapper = mountDialog();
    await clickNext(wrapper);
    await flushPromises();

    await vi.advanceTimersByTimeAsync(SERIAL_PORT_FINDER_POLL_MS);

    await wrapper.setProps({ open: false });
    await flushPromises();

    const timersBefore = vi.getTimerCount();
    await vi.advanceTimersByTimeAsync(SERIAL_PORT_FINDER_POLL_MS * 4);
    expect(vi.getTimerCount()).toBe(timersBefore);
  });

  it('supports manual Check again during step 2', async () => {
    let calls = 0;

    listSerialPorts.mockImplementation(async () => {
      calls += 1;

      if (calls <= 2) {
        return { paths: [], info: {} };
      }

      return { paths: ['COM7'], info: { COM7: { path: 'COM7', kind: 'usb' } } };
    });

    const wrapper = mountDialog();
    await clickNext(wrapper);
    await flushPromises();

    const checkAgain = wrapper
      .findAll('button')
      .filter((button) => button.text().includes('Check again'))[0];

    await checkAgain!.trigger('click');
    await flushPromises();

    expect(wrapper.text()).toContain('COM7');
  });

  it('keeps polling after the troubleshoot hint threshold and documents inline guidance', async () => {
    listSerialPorts.mockResolvedValue({ paths: [], info: {} });

    const wrapper = mountDialog();
    await clickNext(wrapper);
    await flushPromises();
    const callsAfterStart = listSerialPorts.mock.calls.length;

    await vi.advanceTimersByTimeAsync(SERIAL_PORT_FINDER_POLL_MS * 3);
    await flushPromises();

    expect(listSerialPorts.mock.calls.length).toBeGreaterThan(callsAfterStart);

    const source = readFileSync('app/components/SerialPortFinderDialog.vue', 'utf8');

    expect(source).toContain('Still waiting for a port');
    expect(source).toContain('dialout');
  });

  it('reports ports hidden by preferences', async () => {
    let calls = 0;
    localStorage.setItem(
      SERIAL_PORT_SETTINGS_STORAGE_KEY,
      JSON.stringify({
        filterCommonPorts: true,
        excludedPortNames: ['BryansHeadphones'],
        portAliases: [],
      }),
    );

    listSerialPorts.mockImplementation(async () => {
      calls += 1;

      if (calls <= 2) {
        return { paths: [], info: {} };
      }

      return {
        paths: ['/dev/cu.BryansHeadphones'],
        info: { '/dev/cu.BryansHeadphones': { path: '/dev/cu.BryansHeadphones', kind: 'usb' } },
      };
    });

    const wrapper = mountDialog();
    await clickNext(wrapper);
    await flushPromises();

    const checkAgain = wrapper
      .findAll('button')
      .filter((button) => button.text().includes('Check again'))[0];
    await checkAgain!.trigger('click');
    await flushPromises();

    expect(wrapper.text()).toContain('hidden by Preferences → Serial ports');
  });

  it('lets the user pick between dual-port detections', async () => {
    let calls = 0;

    listSerialPorts.mockImplementation(async () => {
      calls += 1;

      if (calls <= 2) {
        return { paths: [], info: {} };
      }

      return {
        paths: ['COM10', 'COM11'],
        info: {
          COM10: { path: 'COM10', kind: 'usb', vid: 0x0403 },
          COM11: { path: 'COM11', kind: 'usb', vid: 0x0403 },
        },
      };
    });

    const wrapper = mountDialog('picker');
    await clickNext(wrapper);
    await flushPromises();

    const checkAgain = wrapper
      .findAll('button')
      .filter((button) => button.text().includes('Check again'))[0];
    await checkAgain!.trigger('click');
    await flushPromises();

    expect(wrapper.text()).toContain('Multiple ports detected');

    const second = wrapper.findAll('button[role="radio"]').find((button) => button.text().includes('COM11'));
    await second!.trigger('click');

    const usePort = wrapper
      .findAll('button')
      .find((button) => button.text().includes('Use this port'));
    await usePort!.trigger('click');

    expect(wrapper.emitted('port-selected')).toEqual([['COM11']]);
  });

  it('writes optional aliases without clobbering unrelated settings', async () => {
    localStorage.setItem(
      SERIAL_PORT_SETTINGS_STORAGE_KEY,
      JSON.stringify({
        filterCommonPorts: false,
        excludedPortNames: ['KeepMe'],
        portAliases: [{ systemName: 'COM3', name: 'Bench' }],
      }),
    );

    let calls = 0;

    listSerialPorts.mockImplementation(async () => {
      calls += 1;

      if (calls <= 2) {
        return { paths: [], info: {} };
      }

      return { paths: ['COM9'], info: { COM9: { path: 'COM9', kind: 'usb' } } };
    });

    const wrapper = mountDialog('preferences');
    await clickNext(wrapper);
    await flushPromises();

    const checkAgain = wrapper
      .findAll('button')
      .filter((button) => button.text().includes('Check again'))[0];
    await checkAgain!.trigger('click');
    await flushPromises();

    const input = wrapper.find('input');
    await input.setValue('Field radio');
    await input.trigger('input');
    await flushPromises();

    const save = wrapper.findAll('button').find((button) => button.text().includes('Save label'));
    expect(save).toBeDefined();
    await save!.trigger('click');

    const stored = JSON.parse(localStorage.getItem(SERIAL_PORT_SETTINGS_STORAGE_KEY)!);

    expect(stored.excludedPortNames).toEqual(['KeepMe']);
    expect(stored.portAliases).toEqual([
      { systemName: 'COM3', name: 'Bench' },
      { systemName: 'COM9', name: 'Field radio' },
    ]);
    expect(wrapper.emitted('preferences-updated')).toHaveLength(1);
  });
});