import type {
  WindowSettingsSchemaInput,
  WindowSettingsSchemaOutput,
} from './windowSettingsSchema';

type WindowSettings = {
  forceFullscreen: boolean;
  gameResolution: [number, number];
};

/** The window settings as the fields of the form hold them. */
export const windowToFormValues = ({
  forceFullscreen,
  gameResolution,
}: WindowSettings): Partial<WindowSettingsSchemaInput> => ({
  resolution: gameResolution
    ? {
        width: gameResolution[0].toString(),
        height: gameResolution[1].toString(),
      }
    : undefined,
  forceFullscreen,
});

/**
 * The window settings to save after `values` changed, `undefined` when neither of them did.
 * The window is saved whole, so the field that did not change is taken from `current`.
 */
export const formValuesToWindow = (
  current: WindowSettings,
  { forceFullscreen, resolution }: Partial<WindowSettingsSchemaOutput>,
): WindowSettings | undefined => {
  if (forceFullscreen === undefined && resolution === undefined) {
    return;
  }

  return {
    forceFullscreen: forceFullscreen ?? current.forceFullscreen,
    gameResolution: resolution
      ? [resolution.width, resolution.height]
      : current.gameResolution,
  };
};
