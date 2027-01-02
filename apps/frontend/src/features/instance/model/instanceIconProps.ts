import type { Instance } from './instance';

export type InstanceCubeSource = Partial<
  Pick<Instance, 'id' | 'cubeSeed' | 'installStage' | 'timePlayed'>
>;

/** What the icon of an instance takes from it: its own picture, or what its cube shows. */
export const getInstanceIconProps = (instance: Instance | undefined) => ({
  src: instance?.iconPath ?? undefined,
  id: instance?.id,
  cubeSeed: instance?.cubeSeed,
  installStage: instance?.installStage,
  timePlayed: instance?.timePlayed,
});
