// Queries by what a user or a screen reader gets, not by markup or styling.

/** The name of a control: its label, else its text, else its title. */
const nameOf = (element: Element) =>
  element.getAttribute('aria-label') ??
  (element.textContent.trim() || element.getAttribute('title'));

export const buttonNames = (root: ParentNode) =>
  [...root.querySelectorAll('button')].map(nameOf);

export const button = (root: ParentNode, name: string) =>
  [...root.querySelectorAll('button')].find(
    (element) => nameOf(element) === name,
  );

/** Whether it takes no presses, with the focus dropped (`disabled`) or kept (`aria-disabled`). */
export const isBlocked = (element: HTMLButtonElement | null | undefined) =>
  element?.disabled || element?.getAttribute('aria-disabled') === 'true';

/** The group labelled `name` by `aria-label`. */
export const group = (root: ParentNode, name: string) =>
  root.querySelector<HTMLElement>(`[role="group"][aria-label="${name}"]`);
