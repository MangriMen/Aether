import { expect } from 'vitest';

import { waitUntil } from './waitUntil';

const press = (element: Element) =>
  element.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
  );

const options = () => [
  ...document.querySelectorAll<HTMLElement>('[role="option"]'),
];

const openSelect = async (trigger: Element) => {
  press(trigger);
  await waitUntil(() => expect(options()).not.toHaveLength(0));
};

export const chooseOption = async (trigger: Element, name: string) => {
  await openSelect(trigger);

  const option = options().find((element) => element.textContent === name);

  expect(option, `No option named ${name}`).toBeDefined();
  press(option!);
  await waitUntil(() => expect(options()).toHaveLength(0));
};
