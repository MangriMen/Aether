import { createEffect, createSignal } from 'solid-js';

/** The row whose page is shown, found by what the rows say about themselves. */
export const useCurrentRow = () => {
  const [list, setList] = createSignal<HTMLElement>();
  const [row, setRow] = createSignal<HTMLElement>();
  // Rows change places without changing their size.
  const [revision, setRevision] = createSignal(0);

  createEffect(list, (element) => {
    if (!element) {
      return;
    }

    const find = () => {
      setRow(
        element.querySelector<HTMLElement>('[aria-current="page"]') ??
          undefined,
      );
      setRevision((count) => count + 1);
    };

    const observer = new MutationObserver(find);

    observer.observe(element, {
      subtree: true,
      childList: true,
      attributeFilter: ['aria-current'],
    });
    find();

    return () => observer.disconnect();
  });

  return { list, setList, row, revision };
};
