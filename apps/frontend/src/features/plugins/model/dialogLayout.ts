/**
 * A plugin's question: title, scrolling content, buttons. The column may not grow with a long
 * word, or the buttons would leave the window sideways.
 */
export const PLUGIN_DIALOG_CLASS =
  'grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] gap-3 overflow-hidden';

/** The title beside the close button: a long name wraps and cannot take the whole window. */
export const PLUGIN_DIALOG_TITLE_CLASS =
  'pr-8 max-h-24 overflow-y-auto wrap-anywhere leading-snug';
