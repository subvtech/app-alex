import { mockNuxtImport } from '@nuxt/test-utils/runtime';
import { afterEach, describe, expect, it, vi } from 'vitest';

mockNuxtImport('useStrapiClient', () => () => vi.fn());
mockNuxtImport('useStrapi', () => () => ({
  delete: vi.fn(),
}));
mockNuxtImport('useStrapiUtils', () => () => ({
  find: vi.fn(),
}));

describe('getOrderedSprints', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('places the current sprint first, future sprints next and past sprints last', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-11T12:00:00'));

    const { getOrderedSprints } = await import('~/pages/projects/[id]/tasks/-composables/useSprints');
    const sprints = [
      { id: 1, title: 'Past older', start_at: '2026-11-01', end_at: '2026-11-10', order: 1 },
      { id: 2, title: 'Future later', start_at: '2026-12-20', end_at: '2026-12-30', order: 4 },
      { id: 3, title: 'Current', start_at: '2026-12-11', end_at: '2026-12-15', order: 3 },
      { id: 4, title: 'Past newer', start_at: '2026-11-20', end_at: '2026-11-30', order: 2 },
      { id: 5, title: 'Future earlier', start_at: '2026-12-16', end_at: '2026-12-19', order: 5 },
    ];

    expect(getOrderedSprints(sprints).map(({ title }) => title)).toEqual([
      'Current',
      'Future earlier',
      'Future later',
      'Past newer',
      'Past older',
    ]);
  });
});
