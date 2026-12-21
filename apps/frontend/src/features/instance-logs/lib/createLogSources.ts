import { createEffect, createMemo, createSignal } from 'solid-js';

import type { Option } from '@/shared/ui-kit';

import { useRunningInstancesContext } from '@/features/instance';
import { dayjs } from '@/shared/format';
import { useTranslation } from '@/shared/i18n';
import { loadedData } from '@/shared/query';

import { useGameLogSources } from '../api/gameLogApi';
import { LIVE_SOURCE as LIVE } from '../model/constants';

/** The logs of an instance as the options of one select, and which of them is shown. */
export const createLogSources = (instanceId: () => string) => {
  const [{ t }] = useTranslation();

  const sources = useGameLogSources(instanceId);
  const sourcesData = () => loadedData(sources);
  const [running] = useRunningInstancesContext();
  const isRunning = () => running.instances[instanceId()]?.isRunning ?? false;
  // The launcher restarted while the game ran: its console log stops where the old launcher
  // did, and only the game's own latest.log goes on.
  const isAdopted = () =>
    isRunning() && (running.instances[instanceId()]?.adopted ?? false);

  // A run starting or ending adds or finishes a console log.
  createEffect(
    isRunning,
    () => {
      void sources.refetch();
    },
    { defer: true },
  );

  const [chosen, setChosen] = createSignal<string>();

  const adoptedGameLog = createMemo(() =>
    sourcesData()?.find(
      (source) => source.kind === 'game' && source.name === 'latest.log',
    ),
  );

  // The log shown first for an adopted game is kept after the game ends, so the view does not
  // jump to the console log on its own.
  const [adoptedDefault, setAdoptedDefault] = createSignal<string>();

  createEffect(
    () => ({ adopted: isAdopted(), gameLog: adoptedGameLog() }),
    ({ adopted, gameLog }) => {
      if (adopted && gameLog && adoptedDefault() === undefined) {
        setAdoptedDefault(gameLog.id);
      }
    },
  );

  const selected = () => chosen() ?? adoptedDefault() ?? LIVE;

  const newestConsole = createMemo(() =>
    sourcesData()?.find((source) => source.kind === 'console'),
  );

  const liveName = () => {
    if (isAdopted()) {
      return t('logs.outputBeforeRestart');
    }

    return isRunning() ? t('logs.live') : t('logs.lastRun');
  };

  const options = createMemo((): Option<string>[] => {
    const live = newestConsole();

    return (sourcesData() ?? []).map((source) => {
      if (source === live) {
        return {
          value: LIVE,
          name: liveName() ?? '',
        };
      }

      const when = source.modified
        ? ` (${dayjs(source.modified).format('L LT')})`
        : '';

      return {
        value: source.id,
        name:
          source.kind === 'console'
            ? `${t('logs.earlierRun') ?? ''}${when}`
            : `${source.name}${when}`,
      };
    });
  });

  const currentOption = createMemo(() => {
    const all = options();

    return all.find((option) => option.value === selected()) ?? all[0];
  });

  const sourceId = createMemo(() => {
    const value = currentOption()?.value;

    return value === LIVE ? newestConsole()?.id : value;
  });

  const currentSource = createMemo(() =>
    sourcesData()?.find((source) => source.id === sourceId()),
  );

  return {
    sources,
    isAdopted,
    isLiveShown: () => currentOption()?.value === LIVE,
    options,
    currentOption,
    sourceId,
    currentSource,
    select: setChosen,
  };
};
