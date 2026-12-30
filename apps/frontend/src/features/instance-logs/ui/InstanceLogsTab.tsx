import { createMemo, Show, type Component } from 'solid-js';

import type { Instance } from '@/features/instance';

import { useRevealInExplorer } from '@/features/instance';
import { copyText } from '@/shared/clipboard';
import { useTranslation } from '@/shared/i18n';
import { LoadError, showToast } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { useGameLogEventListener } from '../api/gameLogApi';
import { createLogFilter } from '../lib/createLogFilter';
import { createLogSources } from '../lib/createLogSources';
import { createLogView } from '../lib/createLogView';
import { filterLogLines } from '../model/logLines';
import { logFilePath } from '../model/logPath';
import { createWrapLinesPreference } from '../model/logViewPrefs';
import { LogSearchField } from './LogSearchField';
import { LogSourceSelect } from './LogSourceSelect';
import { LogToolbar } from './LogToolbar';
import { LogViewer } from './LogViewer';

export type InstanceLogsTabProps = {
  instance: Instance;
  instancePath?: string;
  class?: string;
};

export const InstanceLogsTab: Component<InstanceLogsTabProps> = (props) => {
  const [{ t }] = useTranslation();

  const instanceId = () => props.instance.id;
  const {
    sources,
    refetchSources,
    isFetchingSources,
    isSourcesFailed,
    isAdopted,
    isLiveShown,
    isLatestLogGrowing,
    options,
    currentOption,
    sourceId,
    currentSource,
    select,
  } = createLogSources(instanceId);
  const { levels, setLevels, query, setQuery, lineFilter, searchFilter } =
    createLogFilter();
  const [wrapLines, setWrapLines] = createWrapLinesPreference();

  const view = createLogView({
    instanceId,
    sourceId,
    lineFilter: searchFilter,
    follow: isLatestLogGrowing,
  });

  useGameLogEventListener((event) => {
    if (event.instanceId !== instanceId()) {
      return;
    }

    if (
      !isFetchingSources() &&
      !sources()?.some((source) => source.id === event.sourceId)
    ) {
      refetchSources();
    }

    view.pushLive(event);
  });

  const visibleLines = createMemo(() =>
    filterLogLines(view.lines(), lineFilter()),
  );

  const reveal = useRevealInExplorer();

  const handleReveal = () => {
    const source = currentSource();

    if (!props.instancePath || !source) {
      return;
    }

    void reveal.mutate({ path: logFilePath(props.instancePath, source) });
  };

  const handleCopy = async () => {
    const text = visibleLines()
      .map((line) => line.text)
      .join('\n');

    if (await copyText(text)) {
      showToast({ title: t('logs.copied'), variant: 'success' });
    } else {
      showToast({
        title: t('logs.copyFailed'),
        variant: 'destructive',
        persistent: false,
      });
    }
  };

  const handleRetry = () => {
    if (isSourcesFailed()) {
      refetchSources();
    } else {
      void view.reloadTail();
    }
  };

  const emptyText = () => {
    // No list of logs yet: "no logs" would flash before it comes.
    if (!sources()) {
      return undefined;
    }

    if (!sourceId()) {
      return t('logs.empty');
    }

    if (view.loading()) {
      return undefined;
    }

    if (view.loadingOlder()) {
      return lineFilter() ? t('logs.searching') : undefined;
    }

    // Neither "empty" nor "nothing found" is known of a log read in part.
    if (view.incomplete()) {
      return undefined;
    }

    if (view.lines().length === 0) {
      return t('logs.emptyLog');
    }

    return lineFilter() ? t('logs.noMatches') : undefined;
  };

  const statusText = () => {
    if (view.loadingOlder() && visibleLines().length > 0) {
      return t('logs.loadingOlder');
    }

    return view.searchCut() ? t('logs.searchCut') : undefined;
  };

  return (
    <div class={cn('gap-2 pt-2 flex min-h-0 flex-col', props.class)}>
      <div class='gap-2 flex items-center'>
        <LogSearchField
          class='min-w-0 flex-1'
          value={query()}
          onChange={setQuery}
        />
        <LogSourceSelect
          class='w-72 shrink-0'
          options={options()}
          value={currentOption()}
          onChange={select}
        />
      </div>
      <Show when={isAdopted() && isLiveShown()}>
        <p class='px-1 text-muted-foreground text-xs'>
          {t('logs.adoptedHint')}
        </p>
      </Show>
      <LogToolbar
        levels={levels()}
        onLevelsChange={setLevels}
        status={statusText()}
        wrap={wrapLines()}
        onWrapChange={setWrapLines}
        canCopy={visibleLines().length > 0}
        onCopy={() => void handleCopy()}
        canOpen={Boolean(sourceId() && props.instancePath)}
        onOpen={handleReveal}
      />
      <Show when={view.incomplete()}>
        <LoadError
          variant='inline'
          message={t('logs.incomplete')}
          onRetry={() => void view.retry()}
        />
      </Show>
      <Show
        when={!isSourcesFailed() && !view.error()}
        fallback={
          <LoadError message={t('logs.loadError')} onRetry={handleRetry} />
        }
      >
        <LogViewer
          class='flex-1'
          lines={visibleLines()}
          hasMoreBefore={view.hasMoreBefore()}
          tailLoaded={view.tailLoaded()}
          wrap={wrapLines()}
          emptyText={emptyText()}
          onLoadOlder={view.loadOlder}
          onLoadNewer={view.loadNewer}
          onReloadTail={view.reloadTail}
        />
      </Show>
    </div>
  );
};
