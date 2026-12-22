import { createRoot, createSignal, flush } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import type { LogSource } from '../../model/gameLog';

const mocks = vi.hoisted(() => ({
  running: undefined as
    | (() => { isRunning: boolean; adopted: boolean } | undefined)
    | undefined,
  sources: undefined as (() => LogSource[] | undefined) | undefined,
}));

vi.mock('@/features/instance', () => ({
  useRunningInstancesContext: () => [
    {
      instances: {
        get a() {
          return mocks.running!();
        },
      },
    },
  ],
}));
vi.mock('@/shared/i18n', () => ({
  useTranslation: () => [{ t: (key: string) => key }],
}));
vi.mock('../../api/gameLogApi', () => ({
  useGameLogSources: () => ({
    data: () => mocks.sources!(),
    refetch: () => {},
    isFetching: () => false,
    isFailed: () => false,
  }),
}));

import { createLogSources } from '../createLogSources';

const source = (kind: LogSource['kind'], name: string): LogSource => ({
  id: name,
  name,
  kind,
  size: 0,
  modified: null,
});

const CONSOLE = source('console', 'console.log');
const LATEST = source('game', 'latest.log');

describe('createLogSources', () => {
  it('keeps latest.log of an adopted game shown after the game ends', () => {
    const ctx = createRoot((dispose) => {
      const [running, setRunning] = createSignal<
        { isRunning: boolean; adopted: boolean } | undefined
      >({ isRunning: true, adopted: true });
      const [sources, setSources] = createSignal<LogSource[]>();

      mocks.running = running;
      mocks.sources = sources;

      return {
        dispose,
        setRunning,
        setSources,
        logs: createLogSources(() => 'a'),
      };
    });
    flush();

    ctx.setSources([CONSOLE, LATEST]);
    flush();
    expect(ctx.logs.sourceId()).toBe('latest.log');

    ctx.setRunning(undefined);
    ctx.setSources([CONSOLE, LATEST]);
    flush();
    expect(ctx.logs.sourceId()).toBe('latest.log');
    ctx.dispose();
  });

  it('shows the console log of a game this launcher started', () => {
    const ctx = createRoot((dispose) => {
      mocks.running = () => ({ isRunning: true, adopted: false });
      mocks.sources = () => [CONSOLE, LATEST];

      return { dispose, logs: createLogSources(() => 'a') };
    });
    flush();

    expect(ctx.logs.sourceId()).toBe('console.log');
    ctx.dispose();
  });
});
