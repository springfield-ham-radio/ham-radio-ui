import { describe, expect, it } from 'vitest';
import { reactive } from 'vue';
import { getSettingAtPath, setSettingAtPath } from '../../app/utils/settings-path.ts';

describe('settings-path', () => {
  it('should read a nested setting by dot path', () => {
    const settings = {
      block1: { pcbaud: '9600', pwdon: true },
    };

    expect(getSettingAtPath(settings, 'block1.pcbaud')).toBe('9600');
    expect(getSettingAtPath(settings, 'block1.pwdon')).toBe(true);
  });

  it('should write a nested setting without mutating the original', () => {
    const settings = {
      block1: { pcbaud: '9600', pwdon: true },
    };

    const next = setSettingAtPath(settings, 'block1.pcbaud', '57600');

    expect(next.block1).toEqual({ pcbaud: '57600', pwdon: true });
    expect(settings.block1).toEqual({ pcbaud: '9600', pwdon: true });
  });

  it('should write through Vue reactive settings used by the form', () => {
    const settings = reactive({
      block1: { pcbaud: '9600', pwdon: true },
      powerOn: [{ pwron: 'HELLO !!' }],
    });

    const next = setSettingAtPath(settings, 'block1.pcbaud', '57600');

    expect(getSettingAtPath(next, 'block1.pcbaud')).toBe('57600');
    expect(getSettingAtPath(next, 'powerOn.0.pwron')).toBe('HELLO !!');
    expect(settings.block1.pcbaud).toBe('9600');
  });

  it('should write an array element by numeric path segment', () => {
    const settings = {
      powerOn: [{ pwron: 'HELLO !!' }, { pwron: 'PM ONE' }],
    };

    const next = setSettingAtPath(settings, 'powerOn.0.pwron', 'HAMBENCH');

    expect(next.powerOn).toEqual([{ pwron: 'HAMBENCH' }, { pwron: 'PM ONE' }]);
    expect(settings.powerOn[0]).toEqual({ pwron: 'HELLO !!' });
  });

  describe('null slot materialization', () => {
    it('materializes fmRadioList.0.freq when slot is null', () => {
      const settings = { fmRadioList: [null, null] };

      const next = setSettingAtPath(settings, 'fmRadioList.0.freq', 88_100_000);

      expect(next.fmRadioList).toEqual([{ freq: 88_100_000 }, null]);
      expect(settings.fmRadioList).toEqual([null, null]);
    });

    it('materializes fmRadioList.0.name when slot is null', () => {
      const settings = { fmRadioList: [null, null] };

      const next = setSettingAtPath(settings, 'fmRadioList.0.name', 'WXIA-FM');

      expect(next.fmRadioList).toEqual([{ name: 'WXIA-FM' }, null]);
      expect(settings.fmRadioList).toEqual([null, null]);
    });

    it('materializes nested null under an object key', () => {
      const settings = { block: null as unknown as Record<string, unknown> };

      const next = setSettingAtPath(settings, 'block.nested.value', 'x');

      expect(next.block).toEqual({ nested: { value: 'x' } });
      expect(settings.block).toBeNull();
    });

    it('materializes a field on a null slot inside a nested array', () => {
      const settings = { outer: [{ inner: null }] };

      const next = setSettingAtPath(settings, 'outer.0.inner.field', 1);

      expect(next.outer).toEqual([{ inner: { field: 1 } }]);
      expect(settings.outer).toEqual([{ inner: null }]);
    });

    it('materializes null slots on Vue reactive arrays', () => {
      const settings = reactive({ fmRadioList: [null, null] });

      const next = setSettingAtPath(settings, 'fmRadioList.0.freq', 88_100_000);

      expect(getSettingAtPath(next, 'fmRadioList.0.freq')).toBe(88_100_000);
      expect(settings.fmRadioList[0]).toBeNull();
    });

    it('still creates missing intermediate containers', () => {
      const settings = {};

      const next = setSettingAtPath(settings, 'a.b.c', 'deep');

      expect(next).toEqual({ a: { b: { c: 'deep' } } });
    });

    it('does not replace real objects at intermediates', () => {
      const settings = {
        block: { keep: true, nested: { x: 1 } },
      };

      const next = setSettingAtPath(settings, 'block.nested.y', 2);

      expect(next.block).toEqual({ keep: true, nested: { x: 1, y: 2 } });
      expect(settings.block.nested).toEqual({ x: 1 });
    });
  });
});
