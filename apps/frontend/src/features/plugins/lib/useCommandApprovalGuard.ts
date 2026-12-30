import { createSignal, onSettled } from 'solid-js';

/** How long an allow stays out of reach once a question shows. */
export const ARM_DELAY_MS = 700;

/**
 * What keeps a question about a command from being answered by accident, together with the clock
 * of the time left. Made anew for each question.
 */
export const useCommandApprovalGuard = () => {
  const [now, setNow] = createSignal(Date.now());
  onSettled(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  });

  // The next question takes the place of this one at once, so a second click meant for the
  // last one must not reach it: an allow waits a moment after a question appears.
  const [armed, setArmed] = createSignal(false);
  onSettled(() => {
    const armTimer = setTimeout(() => setArmed(true), ARM_DELAY_MS);
    return () => clearTimeout(armTimer);
  });

  const [denyButton, setDenyButton] = createSignal<HTMLButtonElement>();
  // Enter must never land on "always": the safe answer holds the focus.
  onSettled(() => {
    const focusTimer = setTimeout(() => denyButton()?.focus(), 0);
    return () => clearTimeout(focusTimer);
  });

  return { now, armed, setDenyButton };
};
