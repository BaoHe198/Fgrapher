// The photos a spot shows in its preview on Bản đồ F, and the order they
// come in. No imports, so both the service that reads them and the cards
// that draw them can use it, and it can be tested without a database.

export interface PlacePreviewPhoto {
  url: string;
  /** Who took it, when it comes from a provider's album shot at the spot. */
  credit: string | null;
  /** That album's page. */
  href: string | null;
}

/** How many photos a spot's preview on Bản đồ F shows at most. */
export const PLACE_PREVIEW_PHOTO_LIMIT = 6;

export interface PreviewAlbum {
  /** The album's approved photos, in the album's own order. */
  photos: string[];
  credit: string | null;
  href: string | null;
}

/**
 * The spot's cover first: it is the picture chosen to stand for the place.
 * Then photos from providers' albums shot there, one from each album before
 * a second from any, so one album cannot fill the strip and every provider
 * who shot there is seen. Then the rest of the spot's own photos.
 *
 * A photo that appears twice (a provider proposed the spot with a picture
 * that is also in their album) is shown once, where it first comes.
 */
export function orderPreviewPhotos({
  own,
  albums,
  limit = PLACE_PREVIEW_PHOTO_LIMIT,
}: {
  /** The spot's own approved photos, cover first. */
  own: string[];
  /** Albums shot at the spot, newest shoot first. */
  albums: PreviewAlbum[];
  limit?: number;
}): { photos: PlacePreviewPhoto[]; total: number } {
  const plain = (url: string): PlacePreviewPhoto => ({
    url,
    credit: null,
    href: null,
  });

  const fromAlbums: PlacePreviewPhoto[] = [];
  const deepest = Math.max(0, ...albums.map((album) => album.photos.length));
  for (let pick = 0; pick < deepest; pick += 1) {
    for (const album of albums) {
      const url = album.photos[pick];
      if (url) fromAlbums.push({ url, credit: album.credit, href: album.href });
    }
  }

  const ordered = [
    ...own.slice(0, 1).map(plain),
    ...fromAlbums,
    ...own.slice(1).map(plain),
  ];
  const seen = new Set<string>();
  const photos = ordered.filter((photo) => {
    if (seen.has(photo.url)) return false;
    seen.add(photo.url);
    return true;
  });
  return { photos: photos.slice(0, limit), total: photos.length };
}
