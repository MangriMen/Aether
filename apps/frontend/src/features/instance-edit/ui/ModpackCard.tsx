import { createMemo, createSignal, Show, type Component } from 'solid-js';

import {
  instanceToContentGetParams,
  useContent,
  useContentVersions,
  type ContentVersion,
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
import { SettingsEntry, SettingsGroup } from '@/shared/settings-layout';
import { Button, Image, Skeleton } from '@/shared/ui-kit';

import {
  getGameChange,
  getListedGameChange,
  isDowngrade,
  type GameChange,
} from '../model/packUpdateTexts';
import { PackVersionsDialog } from './PackVersionsDialog';

export type ModpackCardProps = {
  instance: Instance;
  packInfo: NonNullable<Instance['packInfo']>;
};

/** The pack the instance was made from, with its update. */
export const ModpackCard: Component<ModpackCardProps> = (props) => {
  const [{ t }] = useTranslation();
  const [, { get: getRunning }] = useRunningInstancesContext();

  const { mutate: updateInstance } = useUpdateInstance();
  const [isChoosingVersion, setIsChoosingVersion] = createSignal(false);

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

  // A failed check still tells that the pack is installed by version. The versions of a pack its
  // plugin updates are the plugin's to choose.
  const canChooseVersion = () => {
    const found = check.data();

    return found ? found.status !== 'unknown' : check.isFailed();
  };

  const describeInstall = (gameChange?: GameChange, downgrade = false) => {
    const sentences = [t('instance.instanceSettings.updateDescription')];

    // Before the long text, where it would be missed.
    if (downgrade) {
      sentences.unshift(t('instance.instanceSettings.downgradeWarning'));
    }

    if (gameChange) {
      const key = gameChange.isCertain
        ? 'instance.instanceSettings.updateChangesGame'
        : 'instance.instanceSettings.updateMayChangeGame';

      sentences.push(t(key, { game: gameChange.game }));
    }

    return sentences.join(' ');
  };

  const describeUpdate = () => {
    const found = check.data();

    if (!found) {
      return t('instance.instanceSettings.updateUncheckedDescription');
    }

    if (found.status === 'unknown') {
      return t('instance.instanceSettings.updateByPluginDescription');
    }

    return describeInstall(
      found.status === 'available'
        ? getGameChange(props.instance, found, findVersion(found.versionId))
        : undefined,
    );
  };

  /** Installs the version, `undefined` for one the update picks, once the user agrees. */
  const installOnceAllowed = async (
    version: string | undefined,
    question: Parameters<typeof askConfirmation>[0],
  ) => {
    const id = props.instance.id;
    const allowed = await askConfirmation({
      ...question,
      deny: t('common.cancel'),
      destructive: true,
    });

    // A game or an install may have started while the question was open.
    if (!allowed || isBlocked()) {
      return;
    }

    setIsChoosingVersion(false);
    void updateInstance({ id, version });
  };

  const reinstallQuestion = () => ({
    header: t('instance.instanceSettings.reinstallTitle'),
    description: describeInstall(),
    allow: t('instance.instanceSettings.reinstall'),
  });

  const handleUpdate = () => {
    const found = check.data();
    // The very version the question is about, not whatever is newest by the answer.
    const version =
      found && found.status !== 'unknown' ? found.versionId : undefined;

    void installOnceAllowed(
      version,
      isUpToDate()
        ? reinstallQuestion()
        : {
            header: t('instance.instanceSettings.updateTitle'),
            description: describeUpdate(),
            allow: t('common.update'),
          },
    );
  };

  const handleChoose = (version: ContentVersion) => {
    if (version.id === props.packInfo.version) {
      void installOnceAllowed(version.id, reinstallQuestion());

      return;
    }

    void installOnceAllowed(version.id, {
      header: t('instance.instanceSettings.installVersionTitle', {
        version: version.versionNumber,
      }),
      description: describeInstall(
        getListedGameChange(props.instance, version),
        isDowngrade(props.instance, version, currentVersion()),
      ),
      allow: t('common.install'),
    });
  };

  return (
    <SettingsGroup>
      <SettingsEntry title={t('instance.instanceSettings.modpack')}>
        {/* The buttons wrap under the texts when the pane is narrow. */}
        <div class='gap-3 text-sm flex w-full flex-wrap items-center'>
          <Image class='size-12 p-1' src={content.data()?.iconUrl} />

          <div class='min-w-40 flex flex-1 flex-col'>
            <span class='font-medium wrap-anywhere capitalize'>
              <Show
                when={!content.isLoading()}
                fallback={
                  <Skeleton class='rounded-sm w-full' height={18} width={128} />
                }
              >
                {content.data()?.name ?? props.packInfo.modpackId}
              </Show>
            </span>
            <span class='text-muted-foreground'>
              {currentVersion()?.versionNumber ?? props.packInfo.version}
            </span>
            <Show when={status()}>
              {(text) => <span class='text-muted-foreground'>{text()}</span>}
            </Show>
            <Show when={check.isFailed()}>
              <span class='gap-1 text-muted-foreground flex items-center'>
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
                  // Room between the ring and the letters, the text stays where it was.
                  class='px-1 -mx-1 h-auto w-fit'
                  onClick={() => showPackFiles(props.instance.id)}
                >
                  {t('instance.packFiles.available', { count: count() })}
                </Button>
              )}
            </Show>
          </div>
          <div class='gap-1 ml-auto flex shrink-0 items-center'>
            <Show when={canChooseVersion()}>
              <Button
                size='sm'
                variant='ghost'
                onClick={() => setIsChoosingVersion(true)}
                disabled={isBlocked()}
              >
                {t('instance.instanceSettings.chooseVersion')}
              </Button>
            </Show>
            <Button
              size='sm'
              variant='ghost'
              onClick={handleUpdate}
              // Until the answer comes there is no version to ask about.
              disabled={isBlocked() || check.isPending()}
            >
              {isUpToDate()
                ? t('instance.instanceSettings.reinstall')
                : t('common.update')}
            </Button>
          </div>
          <PackVersionsDialog
            open={isChoosingVersion()}
            onOpenChange={setIsChoosingVersion}
            instance={props.instance}
            installedId={props.packInfo.version}
            blocked={isBlocked()}
            onChoose={handleChoose}
          />
        </div>
      </SettingsEntry>
    </SettingsGroup>
  );
};
