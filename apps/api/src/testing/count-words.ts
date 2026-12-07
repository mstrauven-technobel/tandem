/** One word, one token: enough to test a token budget without the model. */
export const countWords = (text: string): number =>
  text.split(/\s+/).filter((word) => word !== '').length;
