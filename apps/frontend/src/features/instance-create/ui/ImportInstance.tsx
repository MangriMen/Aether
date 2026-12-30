import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { Show, omit } from 'solid-js';

import { ImportInstanceView } from '@/features/instance-import';
import { useImporters } from '@/features/plugins';
import { useTranslation } from '@/shared/i18n';
import { Button, DialogFooter, QueryBoundary, Skeleton } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { TabContentProps } from '../model/tabs';

import { ModpackCatalogLink } from './ModpackCatalogLink';

export type ImportInstanceProps = TabContentProps & ComponentProps<'div'>;

export const ImportInstance: Component<ImportInstanceProps> = (props) => {
  const others = omit(
    props,
    'class',
    'onOpenChange',
    'onOpenPlugins',
    'onOpenModpacks',
  );

  const importers = useImporters();

  const [{ t }] = useTranslation();

  const catalogLink = () => (
    <Show when={props.onOpenModpacks}>
      {(open) => <ModpackCatalogLink onClick={open()} />}
    </Show>
  );

  return (
    <div class={cn('flex flex-col', props.class)} {...others}>
      <QueryBoundary
        query={importers}
        fallback={
          <div class='flex grow items-center justify-center'>
            <Skeleton class='h-8 w-48' data-testid='importers-loading' />
          </div>
        }
        errorClass='grow justify-center'
      >
        {(list) => (
          <Show
            when={list().length > 0}
            fallback={
              <div class='gap-4 flex grow flex-col'>
                <div class='gap-3 flex grow flex-col items-center justify-center'>
                  <span
                    class='
                      text-lg text-muted-foreground text-center
                      whitespace-pre-line
                    '
                  >
                    {t('createInstance.noImportConfigs')}
                  </span>
                  <Button
                    variant='secondary'
                    onClick={() => props.onOpenPlugins?.()}
                  >
                    {t('createInstance.openPlugins')}
                  </Button>
                </div>
                <DialogFooter>{catalogLink()}</DialogFooter>
              </div>
            }
          >
            <ImportInstanceView
              importers={list()}
              footerButtons={(isSubmitting) => (
                <DialogFooter>
                  {catalogLink()}
                  <Button type='submit' loading={isSubmitting()}>
                    {t('createInstance.import')}
                  </Button>
                  <Button
                    variant='secondary'
                    onClick={() => props.onOpenChange?.(false)}
                  >
                    {t('common.cancel')}
                  </Button>
                </DialogFooter>
              )}
              onSubmit={() => props.onOpenChange?.(false)}
            />
          </Show>
        )}
      </QueryBoundary>
    </div>
  );
};
