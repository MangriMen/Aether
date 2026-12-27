import { createMemo, Show, type Component } from 'solid-js';

import {
  instanceToContentGetParams,
  useContent,
  useContentVersions,
} from '@/features/content';
import {
  getLaunchControl,
  usePackUpdate,
  useRunningInstancesContext,
  type Instance,
} from '@/features/instance';
import {
  showPackFiles,
  usePackFiles,
  useUpdateInstance,
} from '@/features/instance-pack';
import { askConfirmation } from '@/shared/dialogs';
import { useTranslation } from '@/shared/i18n';
import { Button, Image, LabeledField, Skeleton } from '@/shared/ui-kit';

import { getGameChange } from '../model/packUpdateTexts';

export type ModpackCardProps = {
  instance: Instance;
  packInfo: NonNullable<Instance['packInfo']>;
};

/** The pack the instance was made from, with its update. */
export const ModpackCard: Component<ModpackCardProps> = (props) => {
  const [{ t }] = useTranslation();
  const [, { get: getRunning }] = useRunningInstancesContext();

  const { mutate: updateInstance } = useUpdateInstance();

  const content = useContent(() => instanceToContentGetParams(props.instance));

  const versions = useContentVersions(() =>
    instanceToContentGetParams(props.instance),
  );

  const findVersion = (id: string) => versions.data()?.find((v) => v.id === id);

  const currentVersion = createMemo(() => findVersion(props.packInfo.version));

  const check = usePackUpdate(() => props.instance);

  const packFiles = usePackFiles(() => props.instance.id);

  const isBlocked = createMemo(
    () =>
      getLaunchControl(
        props.instance.installStage,
        getRunning(props.instance.id),
      ) !== 'play',
  );

  const isUpToDate = () => check.data()?.status === 'up_to_date';

  const status = createMemo(() => {
    const found = check.data();

    if (found?.status === 'up_to_date') {
      return t('instance.instanceSettings.latestVersion');
    }

    if (found?.status === 'available') {
      return t('instance.instanceSettings.versionAvailable', {
        version:
          found.versionName ??
          findVersion(found.versionId)?.versionNumber ??
          found.versionId,
      });
    }
  });

  const describeUpdate = () => {
    const found = check.data();

    if (!found) {
      return t('instance.instanceSettings.updateUncheckedDescription');
    }

    if (found.status === 'unknown') {
      return t('instance.instanceSettings.updateByPluginDescription');
    }

    const description = t('instance.instanceSettings.updateDescription');
    const gameChange =
      found.status === 'available'
        ? getGameChange(props.instance, found, findVersion(found.versionId))
        : undefined;

    if (!gameChange) {
      return description;
    }

    const key = gameChange.isCertain
      ? 'instance.instanceSettings.updateChangesGame'
      : 'instance.instanceSettings.updateMayChangeGame';

    return `${description} ${t(key, { game: gameChange.game })}`;
  };

  const handleUpdate = async () => {
    const id = props.instance.id;
    const found = check.data();
    // The very version the question is about, not whatever is newest by the answer.
    const version =
      found && found.status !== 'unknown' ? found.versionId : undefined;
    const reinstall = isUpToDate();

    const allowed = await askConfirmation({
      header: reinstall
        ? t('instance.instanceSettings.reinstallTitle')
        : t('instance.instanceSettings.updateTitle'),
      description: describeUpdate(),
      allow: reinstall
        ? t('instance.instanceSettings.reinstall')
        : t('common.update'),
      deny: t('common.cancel'),
      destructive: true,
    });

    // A game or an install may have started while the question was open.
    if (!allowed || isBlocked()) {
      return;
    }

    void updateInstance({ id, version });
  };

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
          <Show when={status()}>
            {(text) => <span class='text-sm'>{text()}</span>}
          </Show>
          <Show when={check.isFailed()}>
            <span class='text-sm gap-1 flex items-center'>
              {t('instance.instanceSettings.updateCheckFailed')}
              <Button size='sm' variant='link' onClick={check.refetch}>
                {t('common.retry')}
              </Button>
            </span>
          </Show>
          <Show when={packFiles.data()?.length}>
            {(count) => (
              <Button
                size='sm'
                variant='link'
                class='px-0 h-auto w-fit'
                onClick={() => showPackFiles(props.instance.id)}
              >
                {t('instance.packFiles.available', { count: count() })}
              </Button>
            )}
          </Show>
        </div>
        <div class='gap-1 ml-auto flex items-center'>
          <Button
            size='sm'
            variant='ghost'
            onClick={() => void handleUpdate()}
            // Until the answer comes there is no version to ask about.
            disabled={isBlocked() || check.isPending()}
          >
            {isUpToDate()
              ? t('instance.instanceSettings.reinstall')
              : t('common.update')}
          </Button>
        </div>
      </div>
    </LabeledField>
  );
};
