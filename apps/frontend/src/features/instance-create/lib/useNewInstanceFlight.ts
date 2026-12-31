import { flush } from 'solid-js';

import type { DialogFlight } from '@/shared/page-flight';

import { useNewInstanceCard } from './useNewInstanceCard';

export type NewInstanceFlight = {
  fly: DialogFlight;
  name: string;
  /** Starts the creation; answers whether it went well. */
  create: () => Promise<boolean>;
  /** The form of the dialog, which shows the picture that flies. */
  form: () => HTMLFormElement | null | undefined;
  close: () => void;
};

/**
 * Creates an instance with the dialog held until the new one is on the page, and flies the
 * picture there. The dialog closes as usual when there is nothing to fly to. Answers as `create`
 * does.
 */
export const useNewInstanceFlight = () => {
  const waitForCard = useNewInstanceCard();

  return async ({ fly, name, create, form, close }: NewInstanceFlight) => {
    const card = waitForCard(name);
    const created = create();
    // A refusal closes at once; an install over before the card is drawn still waits for it.
    const id = await Promise.race([
      card,
      created.then((isCreated) => (isCreated ? card : undefined)),
    ]);
    const source = form()?.querySelector<HTMLElement>(
      '[data-flight="picture"]',
    );

    // The list draws the new card.
    flush();

    if (!(id && source && fly({ subjectId: id, source, close }))) {
      close();
    }

    return created;
  };
};
