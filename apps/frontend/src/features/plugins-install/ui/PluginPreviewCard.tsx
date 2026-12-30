import { Show, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Button, CombinedSelect, FieldLabel } from '@/shared/ui-kit';

import type { ProviderPluginPreview } from '../model/pluginProvider';

import { PluginInstallDetails } from './PluginInstallDetails';

export interface ReleaseOption {
  value: string;
  label: string;
}

export type PluginPreviewCardProps = {
  /** The repository the releases belong to, shown while a release has no name of its own. */
  repo: string;
  /** The preview of the selected tag; undefined while it loads or when it failed. */
  preview: ProviderPluginPreview | undefined;
  isPreviewLoading: boolean;
  canInstall: boolean;
  releaseOptions: ReleaseOption[];
  selectedTag: string;
  onReleaseChange: (option: ReleaseOption | null) => void;
  onInstall: () => void;
  onClear: () => void;
  isInstalling: boolean;
};

export const PluginPreviewCard: Component<PluginPreviewCardProps> = (props) => {
  const [{ t }] = useTranslation();

  const hasReleases = () => props.releaseOptions.length > 0;

  return (
    <div class='gap-4 rounded-lg bg-surface p-4 flex flex-col border'>
      {/* Version selector: above the details, so it stays put while they load */}
      <Show when={hasReleases()}>
        <div class='gap-2 flex flex-col'>
          <FieldLabel>{t('plugins.selectVersion')}</FieldLabel>
          <CombinedSelect
            options={props.releaseOptions}
            optionValue='value'
            optionTextValue='label'
            value={
              props.releaseOptions.find((r) => r.value === props.selectedTag) ??
              null
            }
            onChange={props.onReleaseChange}
          />
        </div>
      </Show>

      {/* keyed: the preview goes away while its sections still read it, and the accessor of an
          unkeyed Show throws then (stale value) */}
      <Show
        when={props.preview}
        keyed
        fallback={
          <Show when={props.isPreviewLoading}>
            <p class='text-sm text-muted-foreground'>{t('common.loading')}</p>
          </Show>
        }
      >
        {(preview) => (
          <PluginInstallDetails preview={preview} fallbackName={props.repo} />
        )}
      </Show>

      {/* Actions row: after what is asked for, so that Install is not pressed unread */}
      <div class='gap-2 flex justify-end'>
        <Button variant='secondary' onClick={props.onClear}>
          {t('common.clear')}
        </Button>
        <Button
          variant='default'
          onClick={props.onInstall}
          disabled={!props.canInstall || props.isInstalling}
        >
          {props.isInstalling ? t('common.installing') : t('plugins.install')}
        </Button>
      </div>
    </div>
  );
};
