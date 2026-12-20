import type { ComponentProps } from '@solidjs/web';

import IconMdiFolderOutline from '~icons/mdi/folder-outline';
import IconMdiGithub from '~icons/mdi/github';
import { Show, type Component, omit } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export type PluginSourceBadgeProps = {
  /**
   * `PluginDto.verified`: the `.wasm` has a reference hash checked on every load.
   */
  verified: boolean;
};

/**
 * Where a plugin came from: a release (integrity checked) or a local folder (not).
 * Information, not a warning.
 */
export const PluginSourceBadge: Component<
  ComponentProps<'span'> & PluginSourceBadgeProps
> = (props) => {
  const others = omit(props, 'class', 'verified');

  const [{ t }] = useTranslation();

  return (
    <CombinedTooltip
      label={
        props.verified
          ? t('plugin.sourceGithubDescription')
          : t('plugin.sourceLocalDescription')
      }
      as='span'
      role='img'
      tabIndex={0}
      class={cn('flex text-muted-foreground', props.class)}
      aria-label={
        props.verified ? t('plugin.sourceGithub') : t('plugin.sourceLocal')
      }
      {...others}
    >
      <Show when={props.verified} fallback={<IconMdiFolderOutline />}>
        <IconMdiGithub />
      </Show>
    </CombinedTooltip>
  );
};
