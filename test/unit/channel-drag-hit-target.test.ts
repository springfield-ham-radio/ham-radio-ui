// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import {
  CHANNEL_DROP_PANE_ATTR,
  CHANNEL_ROW_SLOT_ATTR,
  hitChannelDropTarget,
} from '../../app/utils/channel-drag.ts';

describe('hitChannelDropTarget', () => {
  it('hits a row slot when the pointer is over a td cell, not only the drag grip', () => {
    const root = document.createElement('div');
  root.setAttribute(CHANNEL_DROP_PANE_ATTR, 'target-radio');

    const table = document.createElement('table');
    const tbody = document.createElement('tbody');
    const row = document.createElement('tr');
    row.className = 'channel-row-live';
    row.setAttribute(CHANNEL_ROW_SLOT_ATTR, '5');

    const dragCell = document.createElement('td');
    dragCell.append(document.createElement('span'));
    const nameCell = document.createElement('td');
    nameCell.textContent = 'Repeater';
    nameCell.id = 'hover-cell';

    row.append(dragCell, nameCell);
    tbody.append(row);
    table.append(tbody);
    root.append(table);
    document.body.append(root);

    const cell = root.querySelector('#hover-cell')!;

    cell.getBoundingClientRect = () => ({
      top: 20,
      bottom: 40,
      left: 40,
      right: 120,
      width: 80,
      height: 20,
      x: 40,
      y: 20,
      toJSON: () => ({}),
    });

    document.elementsFromPoint = () => [cell, row, tbody, table, root];

    const hit = hitChannelDropTarget(60, 30, root);

    expect(hit.cardId).toBe('target-radio');
    expect(hit.insert).toEqual({ kind: 'before-row', channelNumber: 5 });
    expect(hit.rowSlot).toBe(5);
  });
});
