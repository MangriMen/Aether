export interface Picture {
  width: number;
  height: number;
}

/**
 * Keeps drawn pictures up to a total of pixels, which is what they cost in memory; the one
 * unused for the longest goes first.
 */
export const createPictureCache = <T extends Picture>(maxPixels: number) => {
  const pictures = new Map<string, T>();
  let pixels = 0;

  const drop = (key: string) => {
    const picture = pictures.get(key);

    if (picture) {
      pixels -= picture.width * picture.height;
      pictures.delete(key);
    }
  };

  return {
    get: (key: string): T | undefined => {
      const picture = pictures.get(key);

      // A map keeps the order of insertion: put it back as the newest.
      if (picture) {
        pictures.delete(key);
        pictures.set(key, picture);
      }

      return picture;
    },
    set: (key: string, picture: T): void => {
      drop(key);
      pictures.set(key, picture);
      pixels += picture.width * picture.height;

      for (const oldest of pictures.keys()) {
        if (pixels <= maxPixels || oldest === key) {
          break;
        }

        drop(oldest);
      }
    },
    clear: (): void => {
      pictures.clear();
      pixels = 0;
    },
  };
};
