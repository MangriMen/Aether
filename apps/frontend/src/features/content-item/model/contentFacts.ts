import { type ContentItem, toKnownDate } from '@/features/content';
import { MOD_LOADER_NAMES } from '@/features/minecraft';

type Side = NonNullable<ContentItem['clientSide']>;

const LINK_KINDS = [
  'source',
  'issues',
  'wiki',
  'discord',
] as const satisfies (keyof ContentItem['links'])[];

/** A provider may send anything as an address; only a web page is offered to open. */
const toWebUrl = (url: string | null | undefined): string | undefined => {
  if (!url || !URL.canParse(url)) {
    return undefined;
  }

  const { protocol, href } = new URL(url);

  return protocol === 'https:' || protocol === 'http:' ? href : undefined;
};

/** The sites of the ids Modrinth names; a provider may send any other. */
const DONATION_SITES: Partial<Record<string, string>> = {
  patreon: 'Patreon',
  bmac: 'Buy Me a Coffee',
  paypal: 'PayPal',
  github: 'GitHub Sponsors',
  'ko-fi': 'Ko-fi',
};

/** A donation page asks for money, so only a page served securely is offered. */
const toDonations = (links: ContentItem['links'] | undefined) =>
  (links?.donations ?? []).flatMap(({ platform, url }) => {
    const webUrl = toWebUrl(url);

    return webUrl?.startsWith('https:')
      ? [
          {
            site: Object.hasOwn(DONATION_SITES, platform)
              ? DONATION_SITES[platform]
              : undefined,
            url: webUrl,
          },
        ]
      : [];
  });

const toLicense = (license: ContentItem['license']) => {
  const id = license?.id.trim();
  const name =
    license?.name?.trim() ||
    // SPDX has no id for a licence of the author's own: Modrinth spells it out.
    (id?.startsWith('LicenseRef-')
      ? id.slice('LicenseRef-'.length).replaceAll('-', ' ')
      : id);

  return name ? { name, url: toWebUrl(license?.url) } : undefined;
};

/** A side that is not needed says nothing when the other one is not needed either. */
const toSides = (
  client: Side | null | undefined,
  server: Side | null | undefined,
) =>
  client === 'unsupported' && server === 'unsupported'
    ? {}
    : { client: client ?? undefined, server: server ?? undefined };

/**
 * What a provider knows about a project, ready to be listed. What it did not
 * send is absent, so that no row is drawn for it.
 */
export const getContentFacts = (item: ContentItem) => {
  const downloads = item.downloads ? Number(item.downloads) : Number.NaN;

  return {
    downloads: Number.isFinite(downloads) ? downloads : undefined,
    updated: toKnownDate(item.dateUpdated),
    loaders: (item.loaders ?? []).map((loader) => MOD_LOADER_NAMES[loader]),
    alsoDatapack: item.alsoDatapack,
    gameVersions: item.gameVersions ?? [],
    categories: item.categories ?? [],
    sides: toSides(item.clientSide, item.serverSide),
    license: toLicense(item.license),
    links: LINK_KINDS.flatMap((kind) => {
      const url = toWebUrl(item.links?.[kind]);

      return url ? [{ kind, url }] : [];
    }),
    donations: toDonations(item.links),
  };
};

export type ContentFactsData = ReturnType<typeof getContentFacts>;

export const hasContentFacts = (facts: ContentFactsData): boolean =>
  facts.downloads !== undefined ||
  facts.updated !== undefined ||
  facts.license !== undefined ||
  facts.sides.client !== undefined ||
  facts.sides.server !== undefined ||
  facts.loaders.length > 0 ||
  facts.gameVersions.length > 0 ||
  facts.categories.length > 0 ||
  facts.links.length > 0 ||
  facts.donations.length > 0;
