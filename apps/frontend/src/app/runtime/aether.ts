import { isDebug, setIsDebug } from '@/shared/log';

const windowMethods = {
  toggleDebug: () =>
    // oxlint-disable-next-line no-console
    console.debug(setIsDebug(!isDebug()) ? 'Debug enabled' : 'Debug disabled'),
};

declare global {
  interface Window {
    /** Called by hand from the devtools console. */
    _AETHER_: typeof windowMethods;
  }
}

export const exposeWindowMethods = () => {
  window._AETHER_ = windowMethods;
};
