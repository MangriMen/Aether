import type { Accessor } from 'solid-js';

import {
  gameLogCommands,
  gameLogEvents,
  useEventListener,
} from '@/platform/ipc';
import { useAnsweredQuery } from '@/shared/query';

import type { GameLogEvent, LogSource } from '../model/gameLog';

import { PAGE_BYTES } from '../model/constants';
import { gameLogKeys } from './gameLogQueryKeys';

export const useGameLogSources = (instanceId: Accessor<string>) =>
  useAnsweredQuery(() => {
    const id = instanceId();

    return {
      queryKey: gameLogKeys.sources(id),
      queryFn: (): Promise<LogSource[]> => gameLogCommands.listLogs(id),
      // Logs come and go with game runs, not with anything the UI could subscribe to.
      staleTime: 0,
      gcTime: 0,
    };
  });

export const readGameLogTail = (instanceId: string, sourceId: string) =>
  gameLogCommands.readLog(instanceId, sourceId, { kind: 'tail' }, PAGE_BYTES);

export const readGameLogBefore = (
  instanceId: string,
  sourceId: string,
  at: number,
  maxBytes: number = PAGE_BYTES,
) =>
  gameLogCommands.readLog(
    instanceId,
    sourceId,
    { kind: 'before', at },
    maxBytes,
  );

export const readGameLogAfter = (
  instanceId: string,
  sourceId: string,
  at: number,
) =>
  gameLogCommands.readLog(
    instanceId,
    sourceId,
    { kind: 'after', at },
    PAGE_BYTES,
  );

/** New lines of the game's console log, in batches. Listens while the owner is mounted. */
export const useGameLogEventListener = (
  callback: (event: GameLogEvent) => void,
) => {
  useEventListener(gameLogEvents.gameLogEventDto, (e) => {
    callback(e.payload);
  });
};
