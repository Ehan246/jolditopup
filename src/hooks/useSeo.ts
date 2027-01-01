import { useEffect, useMemo, useRef, useState } from 'react';
import { subscribeSeoSettings } from '../services/realtimeCmsService';
import type { SeoSettings } from '../types/store';
import {
  clearCachedSeoSettings,
  getCachedSeoSettings,
  saveCachedSeoSettings,
} from '../utils/storefrontCache';
import {
  applySeoMetadataToDocument,
  DEFAULT_SEO_META_DESCRIPTION,
  DEFAULT_SEO_META_TITLE,
  DEFAULT_SEO_SETTINGS,
  resolveEffectiveSeoMetadata,
} from '../utils/adminLogic';

function readInitialDocumentDefaults(): {
  title: string;
  description: string;
} {
  if (typeof document === 'undefined') {
    return {
      title: DEFAULT_SEO_META_TITLE,
      description: DEFAULT_SEO_META_DESCRIPTION,
    };
  }
  const initialTitle = (document.title || '').trim() || DEFAULT_SEO_META_TITLE;
  const descEl = document.querySelector<HTMLMetaElement>(
    'meta[name="description"]'
  );
  const initialDescription =
    (descEl?.getAttribute('content') || descEl?.content || '').trim() ||
    DEFAULT_SEO_META_DESCRIPTION;

  return {
    title: initialTitle,
    description: initialDescription,
  };
}

export interface UseSeoOptions {
  routeTitlePrefix?: string;
  routeTitleSuffix?: string;
}

export function useSeo(options: UseSeoOptions = {}) {
  const initialFallbacksRef = useRef<{
    title: string;
    description: string;
  } | null>(null);
  if (!initialFallbacksRef.current) {
    initialFallbacksRef.current = readInitialDocumentDefaults();
  }

  const [seoSettings, setSeoSettings] = useState<SeoSettings>(
    () => getCachedSeoSettings() ?? DEFAULT_SEO_SETTINGS
  );

  useEffect(() => {
    const unsub = subscribeSeoSettings((nextSeo, meta) => {
      if (meta.isError) return;
      const cleanSeo: SeoSettings = {
        metaTitle: nextSeo.metaTitle,
        metaDescription: nextSeo.metaDescription,
      };
      setSeoSettings(cleanSeo);
      if (meta.exists) {
        saveCachedSeoSettings(cleanSeo);
      } else {
        clearCachedSeoSettings();
      }
    });
    return () => unsub();
  }, []);

  const effective = useMemo(
    () =>
      resolveEffectiveSeoMetadata(
        seoSettings,
        initialFallbacksRef.current ?? {
          title: DEFAULT_SEO_META_TITLE,
          description: DEFAULT_SEO_META_DESCRIPTION,
        }
      ),
    [seoSettings]
  );

  const pageTitle = useMemo(() => {
    let title = effective.title;
    if (options.routeTitlePrefix?.trim()) {
      title = `${options.routeTitlePrefix.trim()} — ${title}`;
    }
    if (options.routeTitleSuffix?.trim()) {
      title = `${title} — ${options.routeTitleSuffix.trim()}`;
    }
    return title;
  }, [effective.title, options.routeTitlePrefix, options.routeTitleSuffix]);

  useEffect(() => {
    applySeoMetadataToDocument({
      title: pageTitle,
      description: effective.description,
    });
  }, [pageTitle, effective.description]);

  return {
    seoSettings,
    setSeoSettings,
    metaTitle: effective.title,
    metaDescription: effective.description,
    activeDocumentTitle: pageTitle,
    fallbackTitle: initialFallbacksRef.current.title,
    fallbackDescription: initialFallbacksRef.current.description,
  };
}
