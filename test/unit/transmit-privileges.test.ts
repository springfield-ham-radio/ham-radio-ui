import { describe, expect, it } from 'vitest';
import {
  bandNameForFrequency,
  displayBandName,
  hasTransmitPrivilege,
  transmitPrivilegeWarning,
} from '../../app/utils/transmit-privileges.ts';

const GENERAL_CLASS_ID = 'f3a6c1d2-8e7f-4a5b-9d3e-2c4a9b6e7f8d';
const TECHNICIAN_CLASS_ID = 'b7c9d9e4-5f0a-4f2d-9c2d-1e3b8e7a8b5f';
const EXTRA_CLASS_ID = 'd6e8f7a2-3b4c-5d9e-1f2a-8c3b7e4a9f6d';

const generalAssessment = {
  active: true,
  classIds: [GENERAL_CLASS_ID],
  label: 'General',
};

describe('transmit-privileges', () => {
  describe('displayBandName', () => {
    it('strips a trailing numeric suffix used to split overlapping allocations', () => {
      expect(displayBandName('FRS/GMRS-1')).toBe('FRS/GMRS');
      expect(displayBandName('Weather Radio-10')).toBe('Weather Radio');
      expect(displayBandName('2 Meter')).toBe('2 Meter');
    });
  });

  describe('bandNameForFrequency', () => {
    it('returns an empty string when the frequency is missing or outside the band plan', () => {
      expect(bandNameForFrequency(undefined)).toBe('');
      expect(bandNameForFrequency(100_000_000)).toBe('');
    });

    it('resolves amateur allocations from the transmit frequency', () => {
      expect(bandNameForFrequency(146_520_000)).toBe('2 Meter');
      expect(bandNameForFrequency(446_000_000)).toBe('70 Centimeter');
    });

    it('resolves NOAA weather channels by name', () => {
      expect(bandNameForFrequency(162_550_000)).toBe('Weather Radio');
    });

    it('resolves Environment Canada WX8–WX10 channels as Weather Radio', () => {
      expect(bandNameForFrequency(161_650_000)).toBe('Weather Radio');
      expect(bandNameForFrequency(161_775_000)).toBe('Weather Radio');
      expect(bandNameForFrequency(163_275_000)).toBe('Weather Radio');
    });

    it('uses exact channel matches and a display name without the split suffix', () => {
      expect(bandNameForFrequency(462_562_500)).toBe('FRS/GMRS');
      expect(bandNameForFrequency(467_550_000)).toBe('GMRS');
    });
  });

  describe('transmitPrivilegeWarning', () => {
    it('returns undefined for receive-only and non-positive transmit frequencies', () => {
      expect(transmitPrivilegeWarning(0, generalAssessment)).toBeUndefined();
      expect(transmitPrivilegeWarning(-1, generalAssessment)).toBeUndefined();
    });

    it('returns undefined for NOAA Weather Radio allocations', () => {
      for (const frequencyHz of [162_400_000, 162_550_000, 161_650_000, 161_775_000, 163_275_000]) {
        expect(transmitPrivilegeWarning(frequencyHz, generalAssessment)).toBeUndefined();
      }
    });

    it('still warns on genuine out-of-privilege frequencies', () => {
      const generalOnlySegmentHz = 1_805_000;
      const technicianAssessment = {
        active: true,
        classIds: [TECHNICIAN_CLASS_ID],
        label: 'Technician',
      };

      expect(hasTransmitPrivilege(generalOnlySegmentHz, TECHNICIAN_CLASS_ID)).toBe(false);
      expect(hasTransmitPrivilege(generalOnlySegmentHz, GENERAL_CLASS_ID)).toBe(true);
      expect(transmitPrivilegeWarning(generalOnlySegmentHz, technicianAssessment)?.title).toBe(
        'Outside Technician privileges',
      );

      expect(transmitPrivilegeWarning(150_000_000, generalAssessment)?.title).toBe('Outside General privileges');
      expect(transmitPrivilegeWarning(150_000_000, generalAssessment)?.detail).toContain('not in a known allocation');

      expect(transmitPrivilegeWarning(467_550_000, generalAssessment)?.title).toBe('Outside General privileges');
    });

    it('warns when a General license hits an Extra-only 20m CW segment', () => {
      const extraOnlyCwHz = 14_010_000;
      const warning = transmitPrivilegeWarning(extraOnlyCwHz, generalAssessment);

      expect(warning?.title).toBe('Outside General privileges');
      expect(warning?.detail).toMatch(/Amateur Extra/i);
      expect(hasTransmitPrivilege(extraOnlyCwHz, EXTRA_CLASS_ID)).toBe(true);
    });

    it('warns when a General license hits an Extra-only 40m CW segment', () => {
      expect(transmitPrivilegeWarning(7_010_000, generalAssessment)?.title).toBe('Outside General privileges');
    });
  });
});
