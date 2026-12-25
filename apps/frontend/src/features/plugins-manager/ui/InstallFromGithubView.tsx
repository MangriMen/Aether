import { createMemo, Show, type Component } from 'solid-js';

import { InlineError } from '@/features/errors';
import { useTranslation } from '@/shared/i18n';
import { CombinedTextField } from '@/shared/ui-kit';

import type { ReleaseOption } from './PluginPreviewCard';

import { useGithubPluginInstall } from '../lib/useGithubPluginInstall';
import { PluginPreviewCard } from './PluginPreviewCard';

export type InstallFromGithubViewProps = {
  onInstalled?: () => void;
};

export const InstallFromGithubView: Component<InstallFromGithubViewProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  const github = useGithubPluginInstall(() => props.onInstalled?.());

  const releaseOptions = createMemo<ReleaseOption[]>(() =>
    (github.listing()?.releases ?? []).map((r) => ({
      value: r.tagName,
      label: r.isPrerelease
        ? `${r.tagName} (${t('plugins.prerelease')})`
        : r.tagName,
    })),
  );

  const handleReleaseChange = (option: ReleaseOption | null) => {
    if (option) {
      github.selectTag(option.value);
    }
  };

  const authorsStr = createMemo(() => {
    const authors = github.readyPreview()?.manifest.authors;
    return authors ? authors.join(', ') : undefined;
  });

  return (
    <div class='gap-4 flex flex-col'>
      {/* URL input row */}
      <CombinedTextField
        class='flex-1'
        label={t('plugins.githubUrl')}
        inputProps={{
          placeholder: 'https://github.com/owner/repo',
        }}
        value={github.url()}
        onChange={github.changeUrl}
      />

      {/* Loading indicator */}
      <Show when={github.isListLoading()}>
        <p class='text-sm text-muted-foreground'>{t('common.loading')}</p>
      </Show>

      {/* Error message */}
      <Show when={github.failure()}>
        {(err) => (
          <InlineError
            error={err()}
            fallback={t('plugins.githubPreviewError')}
          />
        )}
      </Show>

      {/* Preview card */}
      <Show when={github.listing()}>
        {(data) => (
          <PluginPreviewCard
            repo={data().repo}
            preview={github.readyPreview()}
            isPreviewLoading={github.isPreviewLoading()}
            releaseOptions={releaseOptions()}
            selectedTag={github.selectedTag()}
            onReleaseChange={handleReleaseChange}
            onInstall={github.install}
            onClear={github.clearUrl}
            authors={authorsStr()}
            isInstalling={github.isInstalling()}
          />
        )}
      </Show>
    </div>
  );
};
