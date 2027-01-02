import { onSettled } from 'solid-js';

/** How far the toasts of the app stand from the bottom of the window. */
const TOAST_LIFT = '--toast-lift';

/** Toasts come from the bottom too, and would lie over a bar there: they are raised above it. */
export const useToastLift = () => {
  onSettled(() => {
    const { style } = document.documentElement;

    style.setProperty(TOAST_LIFT, '3.5rem');

    return () => style.removeProperty(TOAST_LIFT);
  });
};
