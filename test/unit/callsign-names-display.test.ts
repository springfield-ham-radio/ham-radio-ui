import { describe, expect, it } from 'vitest';
import {
  callsignInlineLabel,
  callsignMapLabelText,
  callsignNameHoverLine,
  callsignNameMapFirstName,
  lookupSourceLabel,
} from '../../app/utils/callsign-names-display.ts';

describe('callsign-names-display', () => {
  it('formats inline and map labels', () => {
    expect(callsignInlineLabel('K5BRY', 'Bryan Smith')).toBe('K5BRY · Bryan Smith');
    expect(callsignMapLabelText('K5BRY', 'Bryan Smith', 'person')).toBe('K5BRY · Bryan');
    expect(callsignNameMapFirstName('Club Name', 'club')).toBe('Club Name');
  });

  it('builds hover lines and source labels', () => {
    expect(callsignNameHoverLine('Bryan', 'Austin', 'TX')).toBe('Bryan · Austin, TX');
    expect(callsignNameHoverLine('Bryan', undefined, 'TX')).toBe('Bryan · TX');
    expect(lookupSourceLabel('hamqth')).toBe('HamQTH');
    expect(lookupSourceLabel('callook')).toBe('Callook');
  });
});