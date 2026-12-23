import { createMemo, Show, type Component } from 'solid-js';

import {
  instanceToContentGetParams,
  useContent,
  useContentVersions,
} from '@/features/content';
import {
  isInstalled,
  useUpdateInstance,
  type Instance,
} from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { Button, Image, LabeledField, Skeleton } from '@/shared/ui-kit';

export type ModpackCardProps = {
  instance: Instance;
  packInfo: NonNullable<Instance['packInfo']>;
};

/** The pack the instance was made from, with its update. */
export const ModpackCard: Component<ModpackCardProps> = (props) => {
  const [{ t }] = useTranslation();

  const { mutate: updateInstance } = useUpdateInstance();

  const handleUpdate = () => {
    void updateInstance(props.instance.id);
  };

  const content = useContent(() => instanceToContentGetParams(props.instance));

  const versions = useContentVersions(() =>
    instanceToContentGetParams(props.instance),
  );

  const currentVersion = createMemo(() =>
    versions.data()?.find((v) => props.packInfo.version === v.id),
  );

  return (
    <LabeledField
      label={
        <span class='text-lg font-medium'>
          {t('instance.instanceSettings.modpack')}
        </span>
      }
    >
      <div
        class='
          gap-3 rounded-md bg-card/card p-3 text-muted-foreground flex
          items-center
        '
      >
        <Image class='size-12 p-1' src={content.data()?.iconUrl} />

        <div class='flex flex-col'>
          <span class='text-base font-medium capitalize'>
            <Show
              when={!content.isLoading()}
              fallback={
                <Skeleton class='rounded-sm w-full' height={18} width={128} />
              }
            >
              {content.data()?.name ?? props.packInfo.modpackId}
            </Show>
          </span>
          <span>
            {currentVersion()?.versionNumber ?? props.packInfo.version}
          </span>
        </div>
        <div class='gap-1 ml-auto flex items-center'>
          <Button
            size='sm'
            variant='ghost'
            onClick={handleUpdate}
            disabled={!isInstalled(props.instance.installStage)}
          >
            {t('common.update')}
          </Button>
        </div>
      </div>
    </LabeledField>
  );
};
