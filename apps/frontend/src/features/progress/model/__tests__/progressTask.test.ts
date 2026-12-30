import { describe, expect, it } from 'vitest';

import type { ProgressEvent } from '../progressEvent';

import { hasProgressPercent } from '../progressCard';
import {
  getInstanceBars,
  getShownFraction,
  getTaskFraction,
  summarizeTasks,
} from '../progressTask';
import { buildProgressIndex } from '../progressTree';

type Fields = Partial<Omit<ProgressEvent, 'event' | 'status'>> & {
  status?: ProgressEvent['status']['type'];
  event?: ProgressEvent['event'];
};

const bar = (id: string, fields: Fields = {}): ProgressEvent =>
  ({
    progressBarId: id,
    message: '',
    fraction: 0.5,
    stage: null,
    parentId: null,
    mirrorOf: null,
    bytesDone: null,
    bytesTotal: null,
    speed: null,
    cancel: null,
    event: { type: 'file_download', fileName: id },
    ...fields,
    status: { type: fields.status ?? 'running' },
  }) as ProgressEvent;

const game = (id: string, instanceId: string, fields: Fields = {}) =>
  bar(id, {
    ...fields,
    event: {
      type: 'minecraft_download',
      instanceId,
      instanceName: instanceId,
    },
  });

const pack = (id: string, instancePath: string, fields: Fields = {}) =>
  bar(id, {
    ...fields,
    event: {
      type: 'pack_download',
      instancePath,
      packName: id,
    } as ProgressEvent['event'],
  });

const versionFiles = { type: 'minecraft_version_download', version: '1' };

/** A shared download and the mirror of it under `parentId`. */
const shared = (id: string, parentId: string, fields: Fields = {}) => {
  const own = {
    event: versionFiles as ProgressEvent['event'],
    ...fields,
  };

  return [
    bar(id, own),
    bar(`${id}-mirror`, { ...own, parentId, mirrorOf: id }),
  ];
};

const summarize = (...bars: ProgressEvent[]) =>
  summarizeTasks(buildProgressIndex(bars));

describe('summarizeTasks', () => {
  it('should_count_an_install_with_its_shared_downloads_as_one_task', () => {
    const install = game('install', 'a', { fraction: 0.05 });

    expect(
      summarize(
        install,
        ...shared('files', 'install'),
        ...shared('java', 'install', {
          event: { type: 'java_download', version: 21 },
        }),
      ),
    ).toMatchObject({ type: 'running', atWork: [install] });
  });

  it('should_count_two_installs_waiting_on_one_download_as_two_tasks', () => {
    const first = game('first', 'a');
    const second = game('second', 'b');
    const [files, mirror] = shared('files', 'first');

    expect(
      summarize(
        first,
        second,
        files!,
        mirror!,
        bar('other-mirror', { parentId: 'second', mirrorOf: 'files' }),
      ),
    ).toMatchObject({ atWork: [first, second] });
  });

  it('should_count_a_failed_shared_download_as_one_error', () => {
    const install = game('install', 'a', { status: 'failed' });

    expect(
      summarize(install, ...shared('files', 'install', { status: 'failed' })),
    ).toEqual({ type: 'failed', failed: [install] });
  });

  it('should_count_a_shared_download_nobody_waits_on_as_a_task', () => {
    const java = bar('java');

    expect(summarize(java)).toMatchObject({ atWork: [java] });
  });

  it('should_keep_showing_the_work_when_another_task_has_failed', () => {
    const failed = game('failed', 'a', { status: 'failed' });

    expect(summarize(failed, game('running', 'b'))).toMatchObject({
      type: 'running',
      failed: [failed],
    });
  });

  it.each([
    ['done', 'done'],
    ['cancelled', 'cancelled'],
  ] as const)('should_be_%s_when_every_task_is', (status, type) => {
    const install = game('install', 'a', { status });

    expect(summarize(install)).toEqual({ type, tasks: [install] });
  });

  it('should_be_none_when_there_are_no_bars', () => {
    expect(summarize()).toEqual({ type: 'none' });
  });
});

describe('getTaskFraction', () => {
  const taskFraction = (task: ProgressEvent) =>
    getTaskFraction(buildProgressIndex([task]), task);

  it('should_give_the_fraction_of_a_task_that_counts_its_progress', () => {
    expect(taskFraction(game('first', 'a', { fraction: 0.7 }))).toBeCloseTo(
      0.7,
    );
  });

  it('should_have_no_fraction_when_the_task_counts_no_progress', () => {
    expect(taskFraction(pack('first', '', { stage: 'by_plugin' }))).toBeNull();
  });
});

describe('getShownFraction', () => {
  const shownFraction = (...bars: ProgressEvent[]) =>
    getShownFraction(buildProgressIndex(bars), bars[0]!);

  it('should_add_the_files_of_the_version_to_a_standing_install', () => {
    expect(
      shownFraction(
        game('install', 'a', { fraction: 0.05 }),
        ...shared('files', 'install', { fraction: 0.5 }),
      ),
    ).toBeCloseTo(0.37);
  });

  it('should_follow_the_retried_download_and_not_the_failed_one', () => {
    const [, failed] = shared('first', 'install', {
      status: 'failed',
      fraction: null,
    });
    const [, retried] = shared('second', 'install', { fraction: 0.5 });

    expect(
      shownFraction(
        game('install', 'a', { fraction: 0.05 }),
        failed!,
        retried!,
      ),
    ).toBeCloseTo(0.37);
  });

  it('should_not_add_the_files_once_the_install_has_moved_past_them', () => {
    expect(
      shownFraction(
        game('install', 'a', { fraction: 0.69 }),
        ...shared('files', 'install', { status: 'done', fraction: null }),
      ),
    ).toBeCloseTo(0.69);
  });

  it.each([
    [null, 1],
    [1.4, 1],
  ])('should_read_a_fraction_of_%s_as_%s', (fraction, shown) => {
    expect(shownFraction(bar('a', { fraction }))).toBe(shown);
  });

  it('should_have_no_percent_for_an_update_of_the_launcher_of_unknown_size', () => {
    const update = bar('update', {
      fraction: null,
      event: {
        type: 'launcher_update',
        version: '1.0.0',
        currentVersion: '0.9.0',
        phase: 'progress',
      },
    });

    expect(hasProgressPercent(update)).toBe(false);
    expect(hasProgressPercent({ ...update, bytesTotal: 10 })).toBe(true);
  });
});

describe('getInstanceBars', () => {
  const instanceBars = (...bars: ProgressEvent[]) =>
    [...getInstanceBars(buildProgressIndex(bars))].map(([id, root]) => [
      id,
      root.progressBarId,
    ]);

  it('should_name_an_existing_instance_by_the_path_of_its_pack', () => {
    expect(instanceBars(pack('update', 'a'))).toEqual([['a', 'update']]);
  });

  it('should_name_a_new_instance_by_the_install_of_its_game', () => {
    expect(
      instanceBars(pack('new', ''), game('install', 'a', { parentId: 'new' })),
    ).toEqual([['a', 'new']]);
  });

  it('should_prefer_the_install_of_the_game_to_a_pack_going_into_it', () => {
    expect(
      instanceBars(pack('mod', 'a'), game('install', 'a'), pack('other', 'a')),
    ).toEqual([['a', 'install']]);
  });

  it('should_leave_out_a_finished_install', () => {
    expect(instanceBars(game('install', 'a', { status: 'done' }))).toEqual([]);
  });
});
