import { onSettled } from 'solid-js';

const ALLOWED_CONTEXT_MENU_TAGS = new Set(['INPUT', 'SELECT', 'TEXTAREA']);

const preventRightClick = (e: MouseEvent) => {
  if (!(e.target instanceof Element)) {
    return;
  }

  if (ALLOWED_CONTEXT_MENU_TAGS.has(e.target.tagName)) {
    return;
  }

  if (e.target.closest('[data-context-menu-safe="true"]')) {
    return;
  }

  e.preventDefault();
};

export const useBlockContextMenu = () => {
  onSettled(() => {
    document.body.addEventListener('contextmenu', preventRightClick);

    return () =>
      document.body.removeEventListener('contextmenu', preventRightClick);
  });
};
