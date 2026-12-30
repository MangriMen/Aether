// Up to the last character that can end an address: the punctuation of the sentence stays.
const URL_PATTERN = /https?:\/\/\S*[^\s:.,;)»”"']/g;

const decode = (text: string) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};

const toShortName = (url: string) => {
  const [address = ''] = url.split(/[?#]/);
  const [host = '', ...path] = address.replace(/^https?:\/\//, '').split('/');
  const name = path.filter(Boolean).at(-1);

  return name ? decode(name) : host;
};

/** Every address in a message cut to the name of its file, or to its host when it has none. */
export const shortenUrls = (message: string) =>
  message.replace(URL_PATTERN, toShortName);
