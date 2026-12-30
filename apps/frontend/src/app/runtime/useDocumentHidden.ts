import { createSignal, onCleanup } from 'solid-js';

/** Whether the page is not to be seen at all. */
export const useDocumentHidden = () => {
  const [isHidden, setIsHidden] = createSignal(document.hidden);
  const follow = () => setIsHidden(document.hidden);

  document.addEventListener('visibilitychange', follow);
  onCleanup(() => document.removeEventListener('visibilitychange', follow));

  return isHidden;
};
