import { describe, expect, it } from 'vitest';
import {
  aggregateConnection,
  connectionBadgeView,
  connectionCount,
  connectionStateTable,
  CONNECTION_BADGE_COMPACT_BELOW_PX,
} from '../../app/utils/connection-status.ts';

describe('connectionStateTable', () => {
  it('should define five states with icons and colors', () => {
    expect(Object.keys(connectionStateTable)).toEqual([
      'connected',
      'connecting',
      'degraded',
      'error',
      'disconnected',
    ]);
    expect(connectionStateTable.connecting.spin).toBe(true);
  });
});

describe('connectionBadgeView', () => {
  it('should compose label, detail, aria, and tooltip text', () => {
    const view = connectionBadgeView(
      {
        state: 'connected',
        detail: 'CAT',
        tooltip: 'Live CAT session on this serial port.',
      },
      'default',
    );

    expect(view.text).toBe('Connected · CAT');
    expect(view.ariaLabel).toBe('Connected · CAT. Live CAT session on this serial port.');
    expect(view.tooltip).toBe('Live CAT session on this serial port.');
  });

  it('should use aria-label as the compact tooltip', () => {
    const view = connectionBadgeView({ state: 'connecting' }, 'compact');

    expect(view.tooltip).toBe(view.ariaLabel);
    expect(view.tooltip).toContain('Connecting');
  });
});

describe('connectionCount', () => {
  it('should map zero to disconnected and n to a connected label', () => {
    expect(connectionCount(0)).toEqual({ state: 'disconnected' });
    expect(connectionCount(2)).toEqual({ state: 'connected', label: '2 connected' });
  });
});

describe('aggregateConnection', () => {
  it('should prefer the worst state and merge tooltips', () => {
    const status = aggregateConnection([
      { source: 'CAT', status: { state: 'connected', detail: 'CAT' } },
      { source: 'APRS', status: { state: 'connecting', label: 'Detecting' } },
    ]);

    expect(status.state).toBe('connecting');
    expect(status.label).toBe('Detecting');
    expect(status.tooltip).toContain('CAT: Connected · CAT');
    expect(status.tooltip).toContain('APRS: Detecting');
  });

  it('should return disconnected for an empty list', () => {
    expect(aggregateConnection([])).toEqual({ state: 'disconnected' });
  });
});

describe('CONNECTION_BADGE_COMPACT_BELOW_PX', () => {
  it('should match the 22rem header rule', () => {
    expect(CONNECTION_BADGE_COMPACT_BELOW_PX).toBe(352);
  });
});
