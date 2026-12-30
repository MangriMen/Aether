/**
 * Lets a scrolled panel of the install dialog reach its edges, by the padding the dialog has:
 * a smaller one on a low window.
 */
export const DIALOG_BLEED_CLASS = `
  -mx-4 px-4
  [@media(min-height:600px)]:-mx-6 [@media(min-height:600px)]:px-6
`;
