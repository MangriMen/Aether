import { createMemo, For, Show, type Component } from 'solid-js';

import {
  useInstanceContents,
  type LinkedContentSources,
} from '@/features/content';
import { useTranslation } from '@/shared/i18n';
import {
  Button,
  DialogDisclosure,
  DialogFooter,
  DialogScrollArea,
} from '@/shared/ui-kit';

import { toResultGroups, type ResultGroup } from '../model/linkSourcesResult';

const HINTS: Partial<
  Record<
    ResultGroup['kind'],
    'instance.linkSources.copiesHint' | 'instance.linkSources.otherLoaderHint'
  >
> = {
  copies: 'instance.linkSources.copiesHint',
  otherLoader: 'instance.linkSources.otherLoaderHint',
};

const LinkSourcesResultGroup: Component<{ group: ResultGroup }> = (props) => {
  const [{ t }] = useTranslation();

  const hint = () => {
    const key = HINTS[props.group.kind];

    return key && t(key);
  };

  return (
    <DialogDisclosure
      label={t(`instance.linkSources.${props.group.kind}`, {
        count: props.group.count,
      })}
    >
      <div class='gap-2 pt-1 pl-4 flex flex-col'>
        <Show when={hint()}>
          <p class='text-muted-foreground'>{hint()}</p>
        </Show>
        <For each={props.group.lists}>
          {(files) => (
            <ul class='wrap-anywhere'>
              <For each={files}>
                {(file) => (
                  <li>
                    {file.name}
                    <Show when={file.isLinked}>
                      <span class='text-muted-foreground'>
                        {' '}
                        ({t('instance.linkSources.linked')})
                      </span>
                    </Show>
                  </li>
                )}
              </For>
            </ul>
          )}
        </For>
      </div>
    </DialogDisclosure>
  );
};

export type LinkSourcesResultProps = {
  instanceId: string;
  filesCount: number;
  result: LinkedContentSources;
  mainRef: (button: HTMLButtonElement) => void;
  onClose: () => void;
};

/** How many files got their source, and which did not and why. */
export const LinkSourcesResult: Component<LinkSourcesResultProps> = (props) => {
  const [{ t }] = useTranslation();

  const contents = useInstanceContents(() => props.instanceId);
  const groups = createMemo(() =>
    toResultGroups(props.result, contents.data() ?? {}),
  );

  return (
    <>
      <p class='shrink-0' role='status'>
        {t('instance.linkSources.found', {
          found: props.result.linked.length,
          total: props.filesCount,
        })}
      </p>
      <Show when={groups().length > 0}>
        <DialogScrollArea label={t('instance.linkSources.resultList')}>
          <For each={groups()} keyed={(group) => group.kind}>
            {(group) => <LinkSourcesResultGroup group={group()} />}
          </For>
        </DialogScrollArea>
      </Show>
      <DialogFooter class='shrink-0'>
        <Button ref={props.mainRef} onClick={props.onClose}>
          {t('instance.linkSources.done')}
        </Button>
      </DialogFooter>
    </>
  );
};
