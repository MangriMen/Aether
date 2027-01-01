import { describe, expect, it } from 'vitest';

import type { ProgressEvent } from '../progressEvent';

import { buildProgressIndex } from '../progressTree';
import { findSourceSearch } from '../sourceSearch';

const bar = (
  progressBarId: string,
  changes: Partial<ProgressEvent> = {},
): ProgressEvent => ({
  event: {
    type: 'content_identification',
    instanceId: 'one',
    instanceName: 'One',
    fileCount: 4,
  },
  progressBarId,
  fraction: 0.4,
  stage: 'verifying',
  status: { type: 'running' },
  cancel: 'open',
  ...changes,
});

const find = (...bars: ProgressEvent[]) =>
  findSourceSearch(buildProgressIndex(bars), 'one');

describe('findSourceSearch', () => {
  it('should_take_the_bar_at_work_when_the_finished_ones_are_still_there', () => {
    expect(
      find(
        bar('done', { status: { type: 'done' } }),
        bar('cancelled', { status: { type: 'cancelled' } }),
        bar('now'),
      ),
    ).toEqual({
      barId: 'now',
      checked: 2,
      total: 4,
      isAsking: false,
      cancel: 'open',
    });
    expect(find(bar('done', { status: { type: 'done' } }))).toBeUndefined();
  });

  it('should_count_every_file_as_checked_when_the_source_is_asked', () => {
    expect(
      find(bar('now', { fraction: 0.8, stage: 'identifying' })),
    ).toMatchObject({ checked: 4, isAsking: true });
  });

  it('should_pass_over_the_search_of_another_instance', () => {
    expect(
      find(
        bar('other', {
          event: {
            type: 'content_identification',
            instanceId: 'two',
            instanceName: 'Two',
            fileCount: 4,
          },
        }),
      ),
    ).toBeUndefined();
  });
});
