import type { DialogRootProps } from '@kobalte/core/dialog';

import {
  createEffect,
  createMemo,
  createSignal,
  Match,
  omit,
  Switch,
  type Component,
} from 'solid-js';

import {
  isSameProvider,
  useContentProviders,
  type ProviderId,
} from '@/features/content';
import { toProviderId } from '@/features/content-browser';
import { useTranslation } from '@/shared/i18n';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui-kit';

import { useLinkSources } from '../lib/useLinkSources';
import { toSearchProviders } from '../model/searchProviders';
import { LinkSourcesChoice } from './LinkSourcesChoice';
import { LinkSourcesResult } from './LinkSourcesResult';
import { LinkSourcesSearch } from './LinkSourcesSearch';

export type LinkSourcesDialogProps = DialogRootProps & {
  instanceId: string;
  contentPaths: string[];
  onCloseAutoFocus?: (event: Event) => void;
};

/** Looks up where the files came from: asks whom to ask, shows the search and what it found. */
export const LinkSourcesDialog: Component<LinkSourcesDialogProps> = (props) => {
  const others = omit(
    props,
    'instanceId',
    'contentPaths',
    'onOpenChange',
    'onCloseAutoFocus',
  );

  const [{ t }] = useTranslation();

  const providers = useContentProviders();
  const searchable = createMemo(() =>
    toSearchProviders(providers.data() ?? []),
  );
  const [chosenId, setChosenId] = createSignal<ProviderId>();
  // By the id: the list may be read again while the dialog is open.
  const provider = createMemo(
    () =>
      searchable().options.find(({ value }) =>
        isSameProvider(toProviderId(value), chosenId()),
      ) ?? searchable().options[0],
  );

  const sources = useLinkSources({
    instanceId: () => props.instanceId,
    contentPaths: () => props.contentPaths,
    onClose: () => props.onOpenChange?.(false),
  });

  const handleStart = () => {
    const chosen = provider();

    if (chosen) {
      void sources.start(toProviderId(chosen.value));
    }
  };

  // What Enter should press, in the part shown now.
  let mainButton: HTMLButtonElement | undefined;

  const mainRef = (button: HTMLButtonElement) => {
    mainButton = button;
  };

  const focusMain = () => mainButton?.focus();

  // The button pressed last goes away with its part, and the focus with it.
  createEffect(
    () => sources.view(),
    (_, previous) => {
      if (previous !== undefined) {
        focusMain();
      }
    },
  );

  return (
    <Dialog
      {...others}
      onOpenChange={(isOpen) => {
        if (!isOpen) {
          sources.close();
        }
      }}
    >
      <DialogContent
        class='gap-4 flex flex-col overflow-hidden'
        onOpenAutoFocus={(event: Event) => {
          event.preventDefault();
          focusMain();
        }}
        onCloseAutoFocus={props.onCloseAutoFocus}
      >
        <DialogHeader class='shrink-0'>
          <DialogTitle>{t('instance.linkSources.title')}</DialogTitle>
        </DialogHeader>
        <Switch>
          <Match when={sources.view() === 'choice'}>
            <LinkSourcesChoice
              filesCount={props.contentPaths.length}
              options={searchable().options}
              unable={searchable().unable}
              provider={provider()}
              onProviderChange={(option) =>
                setChosenId(option ? toProviderId(option.value) : undefined)
              }
              isLoading={providers.isLoading()}
              isFailed={providers.isFailed()}
              onReload={providers.refetch}
              error={sources.error()}
              mainRef={mainRef}
              onStart={handleStart}
              onClose={sources.close}
            />
          </Match>
          <Match when={sources.view() === 'search'}>
            <LinkSourcesSearch
              filesCount={props.contentPaths.length}
              providerName={provider()?.name ?? ''}
              progress={sources.progress()}
              isCancelling={sources.isCancelling()}
              isCancelBlocked={sources.isCancelBlocked()}
              mainRef={mainRef}
              onCancel={sources.close}
            />
          </Match>
          <Match when={sources.result()}>
            {(result) => (
              <LinkSourcesResult
                instanceId={props.instanceId}
                filesCount={props.contentPaths.length}
                result={result()}
                mainRef={mainRef}
                onClose={sources.close}
              />
            )}
          </Match>
        </Switch>
      </DialogContent>
    </Dialog>
  );
};
