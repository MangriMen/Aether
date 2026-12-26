import { createMemo, createSignal } from 'solid-js';

import {
  useInstallPluginFromProvider,
  usePluginPreview,
  usePluginReleases,
} from '@/features/plugins';
import { debounce } from '@/shared/utils';

const DEBOUNCE_MS = 500;

/** This flow is the one for GitHub, so it names its provider itself. */
const PROVIDER = 'github' as const;

/**
 * Installing a plugin from a GitHub URL: the releases of the URL, the preview of the picked one and
 * its installation. Only what the preview shows can be installed.
 */
export const useGithubPluginInstall = (onInstalled: () => void) => {
  const [url, setUrl] = createSignal('');
  // A new object for every applied URL, the same one again included: each starts over with
  // the default tag.
  const [applied, setApplied] = createSignal({ url: '' });
  const debouncedUrl = createMemo(() => applied().url);

  const applyUrl = (value: string) => setApplied({ url: value });

  const debounceUrl = debounce(applyUrl, DEBOUNCE_MS);

  const changeUrl = (value: string) => {
    setUrl(value);
    debounceUrl(value);
  };

  const clearUrl = () => {
    debounceUrl.clear();
    setUrl('');
    applyUrl('');
  };

  const releasesQuery = usePluginReleases(PROVIDER, debouncedUrl);

  // The list of the URL shown: while the query still holds the list of the previous URL, there
  // is none, so a new URL is never previewed with a tag of the old one.
  const listing = () => {
    const data = releasesQuery.data();

    return data?.url === debouncedUrl() ? data : undefined;
  };

  // The tag to preview is pinned once the list of the applied URL arrives, so a refreshed list
  // does not change the release the user is looking at. It never carries over to another URL.
  const [pick, setPick] = createSignal<
    { of: { url: string }; tag: string } | undefined
  >((previous) => {
    const of = applied();
    const data = listing();

    if (previous?.of === of) {
      return previous;
    }

    return data ? { of, tag: data.defaultTag } : undefined;
  });

  // A pinned tag the list no longer has falls back to the default one.
  const selectedTag = createMemo(() => {
    const data = listing();
    const picked = pick()?.tag;

    if (!data) {
      return '';
    }

    return picked && data.releases.some((r) => r.tagName === picked)
      ? picked
      : data.defaultTag;
  });

  const selectTag = (tag: string) => {
    setPick({ of: applied(), tag });
  };

  const previewQuery = usePluginPreview(PROVIDER, debouncedUrl, selectedTag);
  const installMutation = useInstallPluginFromProvider();

  const isUrlPending = () => url() !== debouncedUrl();

  // Installable only when the preview matches the selected tag and the URL shown. A read that
  // failed keeps the previous answer, which may no longer be what the release holds.
  const readyPreview = createMemo(() => {
    const data = previewQuery.data();

    return data &&
      data.tag === selectedTag() &&
      !previewQuery.isFetching() &&
      !previewQuery.error() &&
      !isUrlPending()
      ? data
      : undefined;
  });

  // Not `isPending`: a second click can come before it is seen.
  let isStarted = false;

  const install = async () => {
    const preview = readyPreview();

    if (!preview || isStarted) {
      return;
    }

    isStarted = true;

    try {
      await installMutation.mutate({
        id: preview.manifest.id,
        name: preview.manifest.name,
        sourceType: PROVIDER,
        identifier: debouncedUrl(),
        tagName: preview.tag,
        archiveSha256: preview.archiveSha256,
        replacesToken: preview.replaces?.token ?? null,
      });
      onInstalled();
    } catch {
      // The mutation shows the error. What would be installed now is shown again before
      // another try.
      previewQuery.refetch();
    } finally {
      isStarted = false;
    }
  };

  return {
    url,
    changeUrl,
    clearUrl,
    listing,
    isListLoading: () => releasesQuery.isFetching() && !listing(),
    selectedTag,
    selectTag,
    readyPreview,
    isPreviewLoading: () => previewQuery.isFetching() || isUrlPending(),
    /** Of the list, else of the preview. */
    failure: () => releasesQuery.error() ?? previewQuery.error(),
    install,
    isInstalling: () => installMutation.isPending,
  };
};
