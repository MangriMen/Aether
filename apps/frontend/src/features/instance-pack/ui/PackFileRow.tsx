import IconMdiMore from '~icons/mdi/dots-vertical';
import { createMemo, For, Show, type Component } from 'solid-js';

import { useRevealInExplorer } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  IconButton,
  ToggleGroup,
  ToggleGroupItem,
} from '@/shared/ui-kit';

import {
  getPackFileOptions,
  type PackCopy,
  type PackFile,
} from '../model/packFiles';

export type PackFileRowProps = {
  file: PackFile;
  disabled: boolean;
  onChoose: (copy: PackCopy) => void;
};

/** A file with its versions, of which the pressed one is in the instance. */
export const PackFileRow: Component<PackFileRowProps> = (props) => {
  const [{ t }] = useTranslation();
  const { mutate: revealInExplorer } = useRevealInExplorer();

  const options = createMemo(() => getPackFileOptions(props.file));
  const inPlace = () => options().find((option) => option.inPlace);

  // A click on the pressed one clears the group: there is always a version in, so it stays.
  const handleChange = (role: string | string[] | null) => {
    const chosen = options().find((option) => option.role === role);

    if (chosen && !chosen.inPlace) {
      props.onChoose({ side: chosen.side, path: props.file.path });
    }
  };

  return (
    <li class='gap-2 py-1 flex items-center'>
      <div class='min-w-0 flex grow flex-col'>
        <span class='text-sm break-all select-text'>{props.file.path}</span>
        <Show when={!inPlace()}>
          <span class='text-xs text-muted-foreground'>
            {t('instance.packFiles.absent')}
          </span>
        </Show>
      </div>
      <ToggleGroup
        class='shrink-0'
        size='sm'
        aria-label={props.file.path}
        value={inPlace()?.role ?? null}
        onChange={handleChange}
        disabled={props.disabled}
      >
        <For each={options()} keyed={(option) => option.role}>
          {(option) => (
            <ToggleGroupItem value={option().role}>
              {t(`instance.packFiles.version.${option().role}`)}
            </ToggleGroupItem>
          )}
        </For>
      </ToggleGroup>
      <DropdownMenu>
        <DropdownMenuTrigger
          as={IconButton}
          variant='ghost'
          class='p-0 shrink-0'
          icon={IconMdiMore}
          aria-label={`${t('common.moreActions')}: ${props.file.path}`}
        />
        <DropdownMenuContent>
          <For each={options()} keyed={(option) => option.role}>
            {(option) => (
              <DropdownMenuItem
                onSelect={() =>
                  void revealInExplorer({ path: option().location })
                }
              >
                {t(`instance.packFiles.reveal.${option().role}`)}
              </DropdownMenuItem>
            )}
          </For>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
};
