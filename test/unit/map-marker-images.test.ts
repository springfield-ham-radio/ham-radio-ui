import { describe, expect, it } from 'vitest';
import { alphaMaskToSdf, MAP_CLUSTER_ICON_PAINT, MAP_SDF_ICON_HALO_PAINT } from '../../app/utils/map-marker-images.ts';

function squareMask(size: number, from: number, to: number): Uint8ClampedArray {
  const data = new Uint8ClampedArray(size * size * 4);

  for (let y = from; y < to; y += 1) {
    for (let x = from; x < to; x += 1) {
      data[(y * size + x) * 4 + 3] = 255;
    }
  }

  return data;
}

function alphaAt(data: Uint8ClampedArray, size: number, x: number, y: number): number {
  return data[(y * size + x) * 4 + 3] ?? 0;
}

describe('map marker images', () => {
  it('encodes a signed distance field with the MapLibre 0.75 edge', () => {
    const size = 40;
    const sdf = alphaMaskToSdf(squareMask(size, 10, 30), size, size);

    expect(alphaAt(sdf, size, 20, 20)).toBe(255);
    expect(alphaAt(sdf, size, 0, 0)).toBe(0);
    expect(alphaAt(sdf, size, 10, 20)).toBeGreaterThan(191);
    expect(alphaAt(sdf, size, 9, 20)).toBeLessThan(192);
    expect(alphaAt(sdf, size, 6, 20)).toBeGreaterThan(0);
    expect(alphaAt(sdf, size, 6, 20)).toBeLessThan(alphaAt(sdf, size, 8, 20));
    expect(sdf[0]).toBe(255);
  });

  it('adds a white halo to tinted SDF markers and slate clusters', () => {
    expect(MAP_SDF_ICON_HALO_PAINT['icon-halo-color']).toBe('#ffffff');
    expect(MAP_SDF_ICON_HALO_PAINT['icon-halo-width']).toBeGreaterThan(0);
    expect(MAP_CLUSTER_ICON_PAINT['icon-color']).toBe('#334155');
  });
});
