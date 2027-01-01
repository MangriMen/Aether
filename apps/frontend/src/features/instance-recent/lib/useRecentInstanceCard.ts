/** The wait before the card of the first instance; its neighbours' follow at once. */
const OPEN_DELAY = 280;
const CLOSE_DELAY = 140;

type CardRow = {
  isExpanded: boolean;
  isMenuOpen: boolean;
  isCardOpen: boolean;
  isAnyCardOpen: boolean;
  onCardOpenChange: (isOpen: boolean) => void;
};

const findPlayButton = (container: HTMLElement | undefined) =>
  container?.querySelector<HTMLElement>('button[data-recent-play]');

const isShortcut = (event: KeyboardEvent) =>
  event.altKey || event.ctrlKey || event.metaKey;

/**
 * When the card of a row is shown, and where the focus goes between the row, the card and the
 * play button.
 */
export const useRecentInstanceCard = (props: CardRow) => {
  let row: HTMLElement | undefined;
  let card: HTMLElement | undefined;

  // Plain variables: read by the handlers alone.
  let isHovered = false;
  let isFocused = false;
  // After a press or a dismissal, until the pointer or the focus leaves.
  let isHeldBack = false;
  let isFocusWanted = false;

  const trigger = () => row!.querySelector<HTMLElement>('button')!;

  const playButton = () => findPlayButton(props.isExpanded ? row : card);

  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen) {
      props.onCardOpenChange(false);
      return;
    }

    // A timer of the card may outlive what started it.
    const isWanted = isHovered || isFocused;

    if (isWanted && !isHeldBack && !props.isExpanded && !props.isMenuOpen) {
      props.onCardOpenChange(true);
    }
  };

  const handlePointerEnter = () => {
    isHovered = true;
  };

  const handlePointerLeave = () => {
    isHovered = false;
    isHeldBack = false;
  };

  const handleFocus = (event: FocusEvent) => {
    const target = event.currentTarget as HTMLElement;

    // A press or a menu that closed focuses the row too; only the keyboard asks for the card.
    if (!target.matches(':focus-visible')) {
      event.preventDefault();
      return;
    }

    isFocused = true;
  };

  const handleBlur = () => {
    isFocused = false;
    isHeldBack = false;
  };

  const handlePress = () => {
    isHeldBack = true;
    props.onCardOpenChange(false);
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    // A modified arrow is a shortcut (Alt+Left goes back).
    if (isShortcut(event)) {
      return;
    }

    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') {
      return;
    }

    // Not for the arrows of the sidebar, which would go to another row.
    event.preventDefault();
    event.stopPropagation();

    if (event.key !== 'ArrowRight') {
      return;
    }

    if (props.isExpanded || props.isCardOpen) {
      playButton()?.focus();
    } else {
      isHeldBack = false;
      isFocusWanted = true;
      props.onCardOpenChange(true);
    }
  };

  const handlePlayKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Tab') {
      // The card is at the end of the document: Tab goes on from the row instead. A button in
      // the row is in its place already, and Tab from the row would come back to it.
      if (!props.isExpanded) {
        isHeldBack = true;
        props.onCardOpenChange(false);
        trigger().focus();
      }

      return;
    }

    if (isShortcut(event)) {
      return;
    }

    if (event.key === 'ArrowLeft' || event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      trigger().focus();

      // After the focus has moved: leaving the button clears it.
      if (event.key === 'Escape') {
        isHeldBack = true;
        props.onCardOpenChange(false);
      }
    }
  };

  const setRow = (element: HTMLElement) => {
    row = element;
  };

  const setCard = (element: HTMLElement) => {
    card = element;

    if (isFocusWanted) {
      isFocusWanted = false;
      // Not in the document yet.
      queueMicrotask(() => findPlayButton(element)?.focus());
    }
  };

  // A launch blocks Play and then puts Stop in its place: nobody has left the card.
  const settleLostFocus = (left: HTMLElement) => {
    if (!left.isConnected) {
      findPlayButton(card)?.focus();
    } else if (left.matches(':disabled')) {
      trigger().focus();
    } else {
      props.onCardOpenChange(false);
    }
  };

  const handleCardFocusOut = (event: FocusEvent) => {
    const next = event.relatedTarget;
    const left = event.target as HTMLElement;

    if (next instanceof Node) {
      if (!(card?.contains(next) || row?.contains(next))) {
        props.onCardOpenChange(false);
      }

      return;
    }

    // Still the answer to this event, only after the focus has settled.
    // eslint-disable-next-line solid/reactivity
    queueMicrotask(() => settleLostFocus(left));
  };

  return {
    setRow,
    setCard,
    /** The row, for a focus that comes back from elsewhere without asking for the card. */
    returnToRow: () => {
      isHeldBack = true;
      return row && trigger();
    },
    isOpen: () => !props.isExpanded && !props.isMenuOpen && props.isCardOpen,
    openDelay: () => (props.isAnyCardOpen ? 0 : OPEN_DELAY),
    closeDelay: CLOSE_DELAY,
    handleOpenChange,
    handlePointerEnter,
    handlePointerLeave,
    handleFocus,
    handleBlur,
    handlePress,
    handleKeyDown,
    handlePlayKeyDown,
    handleCardFocusOut,
  };
};
