// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { computed, defineComponent, h, ref, shallowRef, watch, onBeforeUnmount, useTemplateRef } from 'vue';
import { mount, flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SerialPortFinderDialog from '../../app/components/SerialPortFinderDialog.vue';
import {
  SERIAL_PORT_FINDER_POLL_MS,
  SERIAL_PORT_FINDER_SETTLE_MS,
} from '../../app/utils/serial-port-finder.ts';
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
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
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

  async function advance(ms: number): Promise<void> {
    await vi.advanceTimersByTimeAsync(ms);
    await flushPromises();
  }

  async function clickNext(wrapper: ReturnType<typeof mount>) {
    const next = wrapper.findAll('button').find((button) => button.text().includes('Next'));

    expect(next).toBeDefined();
    await next!.trigger('click');
    await flushPromises();
  }

  async function finishSettle(): Promise<void> {
    await advance(SERIAL_PORT_FINDER_SETTLE_MS + SERIAL_PORT_FINDER_POLL_MS);
  }

  function deferred() {
    let resolve!: () => void;
    const promise = new Promise<void>((done) => {
      resolve = done;
    });

    return { promise, resolve };
  }

  function clickButton(wrapper: ReturnType<typeof mount>, text: string) {
    const button = wrapper.findAll('button').find((candidate) => candidate.text().includes(text));

    expect(button, `button "${text}"`).toBeDefined();
    return button!.trigger('click');
  }

  const buttonStub = defineComponent({
    props: {
      label: { type: String, default: undefined },
      loading: { type: Boolean, default: false },
    },
    setup(props, { attrs, slots }) {
      return () =>
        h(
          'button',
          {
            type: 'button',
            disabled: props.loading,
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
            template:
              '<div class="u-alert"><p>{{ title }}</p><p>{{ description }}</p><slot name="actions" /></div>',
          },
          UFormField: { template: '<div><slot /></div>' },
          UInput: {
            props: ['modelValue', 'placeholder'],
            emits: ['update:modelValue'],
            template:
              '<input :placeholder="placeholder" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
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
    await finishSettle();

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

    await advance(SERIAL_PORT_FINDER_POLL_MS);

    await wrapper.setProps({ open: false });
    await flushPromises();

    const timersBefore = vi.getTimerCount();
    await advance(SERIAL_PORT_FINDER_POLL_MS * 4);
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
    await finishSettle();

    expect(wrapper.text()).toContain('COM7');
  });

  it('keeps polling after the troubleshoot hint threshold and documents inline guidance', async () => {
    listSerialPorts.mockResolvedValue({ paths: [], info: {} });

    const wrapper = mountDialog();
    await clickNext(wrapper);
    await flushPromises();
    const callsAfterStart = listSerialPorts.mock.calls.length;

    await advance(SERIAL_PORT_FINDER_POLL_MS * 3);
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
    await finishSettle();

    expect(wrapper.text()).toContain('hidden by Preferences → Serial ports');
  });

  it('lets the user pick between dual-port detections after the settle window', async () => {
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
    await finishSettle();

    expect(wrapper.text()).toContain('Multiple ports detected');

    const second = wrapper.findAll('button[role="radio"]').find((button) => button.text().includes('COM11'));
    await second!.trigger('click');

    const usePort = wrapper
      .findAll('button')
      .find((button) => button.text().includes('Use this port'));
    await usePort!.trigger('click');

    expect(wrapper.emitted('port-selected')).toEqual([['COM11']]);
  });

  it('merges staggered dual-port adapters before showing the result', async () => {
    let calls = 0;

    listSerialPorts.mockImplementation(async () => {
      calls += 1;

      if (calls <= 2) {
        return { paths: [], info: {} };
      }

      if (calls === 3) {
        return { paths: ['COM10'], info: { COM10: { path: 'COM10', kind: 'usb' } } };
      }

      return {
        paths: ['COM10', 'COM11'],
        info: {
          COM10: { path: 'COM10', kind: 'usb' },
          COM11: { path: 'COM11', kind: 'usb' },
        },
      };
    });

    const wrapper = mountDialog('picker');
    await clickNext(wrapper);
    await flushPromises();

    await advance(600);
    await flushPromises();

    expect(wrapper.text()).toContain('Checking for a second port');
    expect(wrapper.text()).not.toContain('Multiple ports detected');

    await finishSettle();

    expect(wrapper.text()).toContain('Multiple ports detected');
    expect(wrapper.text()).toContain('COM10');
    expect(wrapper.text()).toContain('COM11');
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
    await finishSettle();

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

  it('uses the Kenwood cable placeholder for optional labels', async () => {
    let calls = 0;

    listSerialPorts.mockImplementation(async () => {
      calls += 1;

      if (calls <= 2) {
        return { paths: [], info: {} };
      }

      return { paths: ['COM5'], info: { COM5: { path: 'COM5', kind: 'usb' } } };
    });

    const wrapper = mountDialog('picker');
    await clickNext(wrapper);
    await finishSettle();

    const input = wrapper.find('input');

    expect(input.attributes('placeholder')).toBe('Kenwood cable');
    expect(readFileSync('app/components/SerialPortFinderDialog.vue', 'utf8')).not.toContain('Living room D74');
  });

  it('clears poll errors after a later successful poll', async () => {
    let calls = 0;

    listSerialPorts.mockImplementation(async () => {
      calls += 1;

      if (calls === 2) {
        throw new Error('poll failed');
      }

      return { paths: [], info: {} };
    });

    const wrapper = mountDialog();
    await clickNext(wrapper);
    await flushPromises();

    expect(wrapper.text()).toContain('Serial port polling failed');

    await advance(SERIAL_PORT_FINDER_POLL_MS);
    await flushPromises();

    expect(wrapper.text()).not.toContain('Serial port polling failed');
  });

  it('coalesces Check again during an in-flight poll without overlapping listSerialPorts', async () => {
    let resolvePoll: (() => void) | undefined;
    let calls = 0;

    listSerialPorts.mockImplementation(async () => {
      calls += 1;

      if (calls === 1) {
        return { paths: [], info: {} };
      }

      if (calls === 2) {
        await new Promise<void>((resolve) => {
          resolvePoll = resolve;
        });

        return { paths: [], info: {} };
      }

      return { paths: ['COM8'], info: { COM8: { path: 'COM8', kind: 'usb' } } };
    });

    const wrapper = mountDialog('picker');
    await clickNext(wrapper);
    await flushPromises();

    const checkButtons = () =>
      wrapper.findAll('button').filter((button) => button.text().includes('Check again'));

    await checkButtons()[0]!.trigger('click');
    await flushPromises();

    expect(calls).toBe(2);

    await checkButtons()[0]!.trigger('click');
    await checkButtons()[0]!.trigger('click');
    await advance(SERIAL_PORT_FINDER_POLL_MS * 3);
    await flushPromises();

    expect(calls).toBe(2);

    resolvePoll!();
    await flushPromises();
    await finishSettle();

    expect(calls).toBeGreaterThan(2);
    expect(wrapper.text()).toContain('COM8');
  });

  it('drops stale poll results after Back', async () => {
    let resolvePoll: (() => void) | undefined;
    let calls = 0;

    listSerialPorts.mockImplementation(async () => {
      calls += 1;

      if (calls === 1) {
        return { paths: [], info: {} };
      }

      if (calls === 2) {
        await new Promise<void>((resolve) => {
          resolvePoll = resolve;
        });

        return { paths: ['COM5'], info: { COM5: { path: 'COM5', kind: 'usb' } } };
      }

      return { paths: [], info: {} };
    });

    const wrapper = mountDialog('picker');
    await clickNext(wrapper);
    await flushPromises();

    const back = wrapper.findAll('button').find((button) => button.text().includes('Back'));
    await back!.trigger('click');

    resolvePoll!();
    await flushPromises();
    await advance(SERIAL_PORT_FINDER_SETTLE_MS * 2);

    expect(wrapper.text()).not.toContain('Port detected');
  });

  it('unhides and uses a hidden port in picker mode without clobbering other settings', async () => {
    localStorage.setItem(
      SERIAL_PORT_SETTINGS_STORAGE_KEY,
      JSON.stringify({
        filterCommonPorts: false,
        excludedPortNames: ['BryansHeadphones', 'KeepMe'],
        portAliases: [{ systemName: 'COM3', name: 'Bench' }],
      }),
    );

    let calls = 0;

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

    const wrapper = mountDialog('picker');
    await clickNext(wrapper);
    await flushPromises();

    await wrapper.findAll('button').filter((b) => b.text().includes('Check again'))[0]!.trigger('click');
    await finishSettle();

    const input = wrapper.find('input');
    await input.setValue('Headset rig');
    await input.trigger('input');
    await flushPromises();

    const unhide = wrapper.findAll('button').find((b) => b.text().includes('Unhide and use'));
    expect(unhide).toBeDefined();
    await unhide!.trigger('click');

    const stored = JSON.parse(localStorage.getItem(SERIAL_PORT_SETTINGS_STORAGE_KEY)!);

    expect(stored.excludedPortNames).toEqual(['KeepMe']);
    expect(stored.filterCommonPorts).toBe(false);
    expect(stored.portAliases).toEqual([
      { systemName: 'COM3', name: 'Bench' },
      { systemName: '/dev/cu.BryansHeadphones', name: 'Headset rig' },
    ]);
    expect(wrapper.emitted('port-selected')).toEqual([['/dev/cu.BryansHeadphones']]);
  });

  it('unhides a hidden port in preferences mode and emits preferences-updated', async () => {
    localStorage.setItem(
      SERIAL_PORT_SETTINGS_STORAGE_KEY,
      JSON.stringify({
        filterCommonPorts: false,
        excludedPortNames: ['BryansHeadphones'],
        portAliases: [],
      }),
    );

    let calls = 0;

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

    const wrapper = mountDialog('preferences');
    await clickNext(wrapper);
    await flushPromises();

    await wrapper.findAll('button').filter((b) => b.text().includes('Check again'))[0]!.trigger('click');
    await finishSettle();

    const unhide = wrapper.findAll('button').find((b) => b.text().includes('Unhide'));
    expect(unhide).toBeDefined();
    await unhide!.trigger('click');

    const stored = JSON.parse(localStorage.getItem(SERIAL_PORT_SETTINGS_STORAGE_KEY)!);

    expect(stored.excludedPortNames).toEqual([]);
    expect(wrapper.emitted('preferences-updated')).toHaveLength(1);
    expect(wrapper.emitted('port-selected')).toBeUndefined();
  });

  it('drops stale poll results after close and after unmount without leaking timers', async () => {
    for (const teardown of ['close', 'unmount'] as const) {
      const gate = deferred();
      let calls = 0;

      listSerialPorts.mockReset();
      listSerialPorts.mockImplementation(async () => {
        calls += 1;

        if (calls === 1) {
          return { paths: [], info: {} };
        }

        await gate.promise;
        return { paths: ['COM5'], info: { COM5: { path: 'COM5', kind: 'usb' } } };
      });

      const wrapper = mountDialog('picker');
      await clickNext(wrapper);

      if (teardown === 'close') {
        await wrapper.setProps({ open: false });
      } else {
        wrapper.unmount();
      }

      gate.resolve();
      await advance(SERIAL_PORT_FINDER_SETTLE_MS * 2);

      expect(vi.getTimerCount()).toBe(0);
      expect(calls).toBe(2);

      if (teardown === 'close') {
        expect(wrapper.text()).not.toContain('Port detected');
        expect(wrapper.emitted('port-selected')).toBeUndefined();
      }
    }
  });

  it('ignores a baseline snapshot that resolves after the dialog closes', async () => {
    const gate = deferred();

    listSerialPorts.mockImplementation(async () => {
      await gate.promise;
      return { paths: [], info: {} };
    });

    const wrapper = mountDialog();
    await clickNext(wrapper);
    await wrapper.setProps({ open: false });

    gate.resolve();
    await advance(SERIAL_PORT_FINDER_POLL_MS * 4);

    expect(listSerialPorts).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('resumes polling after Back during an in-flight poll then Next', async () => {
    const gate = deferred();
    let calls = 0;

    listSerialPorts.mockImplementation(async () => {
      calls += 1;

      if (calls === 2) {
        await gate.promise;
      }

      return { paths: [], info: {} };
    });

    const wrapper = mountDialog();
    await clickNext(wrapper);
    expect(calls).toBe(2);

    await clickButton(wrapper, 'Back');
    await clickNext(wrapper);
    const afterRestart = calls;

    expect(afterRestart).toBe(4);

    await advance(SERIAL_PORT_FINDER_POLL_MS * 2);
    expect(calls).toBeGreaterThan(afterRestart);

    gate.resolve();
    await flushPromises();
  });

  it('shows a single port only after the settle window elapses', async () => {
    let calls = 0;

    listSerialPorts.mockImplementation(async () => {
      calls += 1;

      return calls === 1
        ? { paths: [], info: {} }
        : { paths: ['COM5'], info: { COM5: { path: 'COM5', kind: 'usb' } } };
    });

    const wrapper = mountDialog('picker');
    await clickNext(wrapper);

    expect(wrapper.text()).toContain('Port found. Checking for a second port');

    await advance(SERIAL_PORT_FINDER_SETTLE_MS - 1);
    expect(wrapper.text()).not.toContain('Port detected');

    await advance(SERIAL_PORT_FINDER_POLL_MS);
    expect(wrapper.text()).toContain('Port detected');
    expect(calls).toBe(5);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not restart the settle clock when Check again runs during settle', async () => {
    let calls = 0;

    listSerialPorts.mockImplementation(async () => {
      calls += 1;

      return calls === 1
        ? { paths: [], info: {} }
        : { paths: ['COM5'], info: { COM5: { path: 'COM5', kind: 'usb' } } };
    });

    const wrapper = mountDialog('picker');
    await clickNext(wrapper);

    await advance(SERIAL_PORT_FINDER_SETTLE_MS - 100);
    await clickButton(wrapper, 'Check again');
    await flushPromises();
    expect(wrapper.text()).not.toContain('Port detected');

    // A restarted clock would finish at about 1400 + SETTLE_MS, not at the next poll.
    await advance(SERIAL_PORT_FINDER_POLL_MS);
    expect(wrapper.text()).toContain('Port detected');
  });

  it('finishes settle even when a poll fails during the settle window', async () => {
    let calls = 0;

    listSerialPorts.mockImplementation(async () => {
      calls += 1;

      if (calls === 1) {
        return { paths: [], info: {} };
      }

      if (calls >= 3) {
        throw new Error('poll failed');
      }

      return { paths: ['COM5'], info: { COM5: { path: 'COM5', kind: 'usb' } } };
    });

    const wrapper = mountDialog('picker');
    await clickNext(wrapper);
    await finishSettle();

    expect(wrapper.text()).toContain('Port detected');
    expect(wrapper.text()).toContain('COM5');
  });

  it('clears the troubleshoot hint once a port starts settling', async () => {
    vi.setSystemTime(new Date(1_000));
    let plugged = false;

    listSerialPorts.mockImplementation(async () =>
      plugged
        ? { paths: ['COM5'], info: { COM5: { path: 'COM5', kind: 'usb' } } }
        : { paths: [], info: {} },
    );

    const wrapper = mountDialog('picker');
    await clickNext(wrapper);
    await advance(20_000 + SERIAL_PORT_FINDER_POLL_MS);
    expect(wrapper.text()).toContain('Still waiting for a port');

    plugged = true;
    await advance(SERIAL_PORT_FINDER_POLL_MS);

    expect(wrapper.text()).toContain('Port found. Checking for a second port');
    expect(wrapper.text()).not.toContain('Still waiting for a port');
  });

  it('shows settle copy for hidden-only detections', async () => {
    localStorage.setItem(
      SERIAL_PORT_SETTINGS_STORAGE_KEY,
      JSON.stringify({ filterCommonPorts: false, excludedPortNames: ['BryansHeadphones'], portAliases: [] }),
    );
    let calls = 0;

    listSerialPorts.mockImplementation(async () => {
      calls += 1;

      return calls === 1
        ? { paths: [], info: {} }
        : { paths: ['/dev/cu.BryansHeadphones'], info: {} };
    });

    const wrapper = mountDialog('picker');
    await clickNext(wrapper);

    expect(wrapper.text()).toContain('Port found. Checking for a second port');
  });

  it('offers no unhide action for ports hidden by Hide common system ports', async () => {
    localStorage.setItem(
      SERIAL_PORT_SETTINGS_STORAGE_KEY,
      JSON.stringify({ filterCommonPorts: true, excludedPortNames: ['bluetooth-incoming'], portAliases: [] }),
    );
    let calls = 0;

    listSerialPorts.mockImplementation(async () => {
      calls += 1;

      return calls === 1
        ? { paths: [], info: {} }
        : { paths: ['/dev/cu.Bluetooth-Incoming-Port'], info: {} };
    });

    const wrapper = mountDialog('picker');
    await clickNext(wrapper);
    await finishSettle();

    expect(wrapper.text()).toContain('hidden by Preferences → Serial ports');
    expect(wrapper.text()).toContain('Hide common system ports');
    expect(wrapper.findAll('button').some((button) => button.text().includes('Unhide'))).toBe(false);
    expect(wrapper.find('input').exists()).toBe(false);
  });

  it('re-reads serial settings when the dialog reopens', async () => {
    let plugged = '';

    listSerialPorts.mockImplementation(async () =>
      plugged ? { paths: [plugged], info: {} } : { paths: [], info: {} },
    );

    localStorage.setItem(
      SERIAL_PORT_SETTINGS_STORAGE_KEY,
      JSON.stringify({ filterCommonPorts: false, excludedPortNames: ['FirstAdapter'], portAliases: [] }),
    );

    const wrapper = mountDialog('picker');
    await clickNext(wrapper);
    plugged = '/dev/cu.FirstAdapter';
    await finishSettle();
    expect(wrapper.text()).toContain('Unhide and use');

    await wrapper.setProps({ open: false });
    plugged = '';
    localStorage.setItem(
      SERIAL_PORT_SETTINGS_STORAGE_KEY,
      JSON.stringify({ filterCommonPorts: false, excludedPortNames: ['SecondAdapter'], portAliases: [] }),
    );
    await wrapper.setProps({ open: true });
    await clickNext(wrapper);
    plugged = '/dev/cu.SecondAdapter';
    await finishSettle();

    expect(wrapper.text()).toContain('Found /dev/cu.SecondAdapter');
    expect(wrapper.text()).toContain('Unhide and use');
  });

  it('wires preferences serial filters sync from finder unhide', () => {
    const source = readFileSync('app/pages/preferences.vue', 'utf8');

    expect(source).toContain('syncSerialFiltersFromStorage');
    expect(source).toContain('@aliases-synced="syncSerialFiltersFromStorage"');
  });
});