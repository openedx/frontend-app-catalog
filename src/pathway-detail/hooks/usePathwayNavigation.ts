import {
  useEffect, useLayoutEffect, useRef, useState,
} from 'react';

import { SECTION_NAV_ITEMS } from '../sections';

interface PathwayNavigation {
  activeSection: string;
  isNavSticky: boolean;
  selectSection: (sectionId: string) => void;
}

const getSectionFromHash = (hash: string): string | null => {
  const sectionId = hash.slice(1);
  return SECTION_NAV_ITEMS.some(({ id }) => id === sectionId) ? sectionId : null;
};

const getTrackedSections = () => SECTION_NAV_ITEMS
  .map(({ id }) => document.getElementById(id))
  .filter((section): section is HTMLElement => section !== null);

// Clicks push history; scrollspy replaces the hash without adding entries.
const updateHash = (sectionId: string, mode: 'click' | 'scroll') => {
  const hash = `#${sectionId}`;
  if (window.location.hash === hash) {
    return;
  }
  if (mode === 'scroll') {
    window.history.replaceState(
      window.history.state,
      '',
      `${window.location.pathname}${window.location.search}${hash}`,
    );
  } else {
    window.location.hash = hash;
  }
};

// Level check works in both scroll directions; bottom > 0 excludes zero rects (jsdom).
const isPinned = (nav: HTMLElement): boolean => {
  const { top, bottom } = nav.getBoundingClientRect();
  return top <= 0 && bottom > 0;
};

// Zero layout (jsdom/prerender) keeps the stylesheet fallback.
const measureNavHeight = (nav: HTMLElement, page: HTMLElement): number => {
  const { height } = nav.getBoundingClientRect();
  if (height > 0) {
    page.style.setProperty('--pathway-detail-nav-height', `${height}px`);
    return height;
  }

  const cssHeight = parseFloat(getComputedStyle(page).getPropertyValue('--pathway-detail-nav-height'));
  return Number.isFinite(cssHeight) ? cssHeight : 0;
};

const isAtPageBottom = (): boolean => {
  const { scrollHeight } = document.documentElement;
  return scrollHeight > window.innerHeight
    && Math.ceil(window.scrollY + window.innerHeight) >= scrollHeight;
};

const getActiveSectionId = (sections: HTMLElement[], boundary: number): string => {
  if (isAtPageBottom()) {
    return sections[sections.length - 1].id;
  }

  let activeId = sections[0].id;
  sections.forEach((section) => {
    // Fragment scrolling can land a fraction of a CSS pixel below the nav.
    if (section.getBoundingClientRect().top < boundary + 1) {
      activeId = section.id;
    }
  });
  return activeId;
};

export const usePathwayNavigation = (): PathwayNavigation => {
  const initialTargetId = getSectionFromHash(window.location.hash);
  const pendingTargetRef = useRef<string | null>(initialTargetId);
  const navHeightRef = useRef(0);
  // State forces a re-render for hash changes even when derived section is unchanged.
  const [activeHash, setActiveHash] = useState(() => window.location.hash);
  const activeSection = getSectionFromHash(activeHash) ?? SECTION_NAV_ITEMS[0].id;
  const [isNavSticky, setIsNavSticky] = useState(false);
  const [pendingTargetId, setPendingTargetId] = useState<string | null>(initialTargetId);

  // Measure sticky height before aligning pending click/deep-link targets.
  useLayoutEffect(() => {
    const nav = document.querySelector<HTMLElement>('.pathway-detail-nav');
    const page = document.querySelector<HTMLElement>('.pathway-detail-page');
    if (!nav || !page) {
      return;
    }

    navHeightRef.current = measureNavHeight(nav, page);
    if (!pendingTargetId) {
      return;
    }

    const target = document.getElementById(pendingTargetId);
    if (!target) {
      pendingTargetRef.current = null;
      setPendingTargetId(null);
      return;
    }

    // Uses scroll-margin-top just updated from this measurement.
    target.scrollIntoView?.({ block: 'start', behavior: 'instant' });
    if (!isPinned(nav) || isNavSticky) {
      pendingTargetRef.current = null;
      setPendingTargetId(null);
    }
  }, [isNavSticky, pendingTargetId]);

  useEffect(() => {
    const nav = document.querySelector<HTMLElement>('.pathway-detail-nav');
    const page = document.querySelector<HTMLElement>('.pathway-detail-page');
    const sections = getTrackedSections();
    if (!nav || !page || sections.length === 0) {
      return undefined;
    }

    setIsNavSticky(isPinned(nav));

    const syncActiveSection = () => {
      if (pendingTargetRef.current) {
        return;
      }
      const nextSectionId = getActiveSectionId(sections, navHeightRef.current);
      updateHash(nextSectionId, 'scroll');
      setActiveHash(`#${nextSectionId}`);
    };

    const handleScroll = () => {
      setIsNavSticky(isPinned(nav));
      syncActiveSection();
    };
    const handleResize = () => {
      navHeightRef.current = measureNavHeight(nav, page);
      setIsNavSticky(isPinned(nav));
      syncActiveSection();
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  // Fragment navigation assigns the hash before state so render reads it.
  const selectSection = (sectionId: string) => {
    pendingTargetRef.current = sectionId;
    updateHash(sectionId, 'click');
    setActiveHash(`#${sectionId}`);
    setPendingTargetId(sectionId);
  };

  return { activeSection, isNavSticky, selectSection };
};
