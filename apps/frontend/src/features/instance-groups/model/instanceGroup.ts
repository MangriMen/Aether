import { isLauncherError, type LauncherError } from '@/features/errors';
import {
  compareById,
  compareByName,
  type BrokenInstance,
  type Instance,
} from '@/features/instance';

/** A group of instances the user has made; an instance may stand in several. */
export type InstanceGroup = {
  id: string;
  name: string;
  instanceIds: string[];
};

/** What an edit of a group changes: the difference and not the whole, so edits add up. */
export type InstanceGroupEdit = {
  name?: string;
  addInstanceIds: string[];
  removeInstanceIds: string[];
};

/** The edit from what the dialog was opened with to what is chosen in it; none for no change. */
export const getGroupEdit = (
  group: InstanceGroup,
  name: string,
  checkedIds: ReadonlySet<string>,
): InstanceGroupEdit | undefined => {
  const members = new Set(group.instanceIds);
  const edit: InstanceGroupEdit = {
    ...(name !== group.name && { name }),
    addInstanceIds: [...checkedIds].filter((id) => !members.has(id)),
    removeInstanceIds: group.instanceIds.filter((id) => !checkedIds.has(id)),
  };

  const isSame =
    edit.name === undefined &&
    edit.addInstanceIds.length === 0 &&
    edit.removeInstanceIds.length === 0;

  return isSame ? undefined : edit;
};

/** What a group can take: all that read, by name, then its own damaged ones, to take them off. */
export const getMemberOptions = (
  instances: readonly Instance[],
  broken: readonly BrokenInstance[],
  group: InstanceGroup | undefined,
  locale: string,
): (Instance | BrokenInstance)[] => [
  ...[...instances].sort(compareByName(locale)),
  ...broken
    .filter(({ id }) => group?.instanceIds.includes(id))
    .sort(compareById),
];

/** A refusal of the name itself: it belongs under the field and not in a toast. */
export const isGroupNameRefusal = (err: unknown): err is LauncherError =>
  isLauncherError(err) &&
  err.type === 'instance' &&
  (err.payload.code === 'GROUP_NAME_TAKEN' ||
    err.payload.code === 'INVALID_GROUP_NAME');
