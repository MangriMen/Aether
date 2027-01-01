import { showDialog } from '@/shared/dialogs';

import {
  InstanceGroupDialog,
  type InstanceGroupDialogProps,
} from './InstanceGroupDialog';

// An id of its own for each opening: a closed dialog stays for its exit animation, and one
// shown again under its id would keep what it was opened with.
let openings = 0;

/** Opens the dialog of a new group, or of the one given. */
export const showInstanceGroupDialog = (props: InstanceGroupDialogProps = {}) =>
  showDialog(`instanceGroup-${++openings}`, InstanceGroupDialog, props);
