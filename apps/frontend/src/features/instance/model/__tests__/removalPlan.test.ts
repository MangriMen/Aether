import { describe, expect, it } from 'vitest';

import type { BrokenInstance } from '../brokenInstance';
import type { Instance } from '../instance';
import type { RemovalBlock } from '../runningInstances';

import { isSameBroken, planRemoval } from '../removalPlan';

const instance = (id: string, installStage = 'installed') =>
  ({
    id,
    name: `Name of ${id}`,
    created: '2026-01-01',
    installStage,
  }) as Instance;

const DAMAGED = {
  id: 'wreck',
  dir: null,
  origin: 'database',
  reason: { code: 'UNKNOWN_LOADER', payload: { loader: 'x' } },
} as unknown as BrokenInstance;

const plan = (
  selected: (Instance | BrokenInstance)[],
  blocks: Record<string, RemovalBlock> = {},
  lastId?: string,
) =>
  planRemoval(selected, {
    getBlock: (id) => blocks[id],
    pinnedId: 'pinned',
    lastId,
  });

describe('plan of a removal of several instances', () => {
  it('should_keep_the_running_launching_and_removing_ones', () => {
    const { remove, keep } = plan(
      [instance('a'), instance('b'), instance('c'), instance('d')],
      { a: 'running', b: 'launching', c: 'removing' },
    );

    expect(remove.map(({ id }) => id)).toEqual(['d']);
    expect(keep).toEqual([
      { name: 'Name of a', block: 'running' },
      { name: 'Name of b', block: 'launching' },
      { name: 'Name of c', block: 'removing' },
    ]);
  });

  it('should_mark_the_installing_and_the_pinned_ones', () => {
    const { remove } = plan([
      instance('a', 'pack_installing'),
      instance('pinned'),
    ]);

    expect(remove).toMatchObject([
      { id: 'a', isInstalling: true, isPinned: false },
      { id: 'pinned', isInstalling: false, isPinned: true },
    ]);
  });

  it('should_take_a_damaged_one_as_damaged_and_by_value', () => {
    const damaged = structuredClone(DAMAGED);
    const target = plan([damaged]).remove[0]!;

    expect(target).toMatchObject({ isBroken: true, hasFolder: false });
    expect(target.isBroken && isSameBroken(target, damaged)).toBe(true);

    damaged.reason = { code: 'OTHER' } as never;

    expect(target.isBroken && isSameBroken(target, damaged)).toBe(false);
  });

  it('should_put_the_instance_of_the_block_last', () => {
    const { remove } = plan(
      [instance('hero'), instance('a'), instance('b')],
      {},
      'hero',
    );

    expect(remove.map(({ id }) => id)).toEqual(['a', 'b', 'hero']);
  });
});
