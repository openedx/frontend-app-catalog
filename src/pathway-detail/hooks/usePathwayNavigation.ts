import { useEffect, useRef, useState } from 'react';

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

// Update hash without adding history, before state, so share links read it.
const replaceHash = (sectionId: string) => {
  const hash = `#${sectionId}`;
  if (window.location.hash !== hash) {
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}${hash}`);
  }
};

// Level check works in both scroll directions; bottom > 0 excludes zero rects (jsdom).
const isPinned = (nav: HTMLElement): boolean => {
  const { top, bottom } = nav.getBoundingClientRect();
  return top <= 0 && bottom > 0;
};

interface InitialDeepLink {
  // Section whose deep-link scroll is still owed; null once settled.
  pendingTargetId: string | null;
  // Survives observer rebuilds until a first delivery consumes the mount hash.
  awaitingFirstObservation: boolean;
  // Unchanged nav height must not scroll again.
  lastAlignedNavHeight: number | null;
}

export const usePathwayNavigation = (): PathwayNavigation => {
  const mountTargetId = getSectionFromHash(window.location.hash);
  const deepLink = useRef<InitialDeepLink>({
    pendingTargetId: mountTargetId,
    awaitingFirstObservation: mountTargetId !== null,
    lastAlignedNavHeight: null,
  });
  // State forces a re-render for hash changes even when the derived section is unchanged.
  const [activeHash, setActiveHash] = useState<string>(() => window.location.hash);
  const activeSection = getSectionFromHash(activeHash) ?? SECTION_NAV_ITEMS[0].id;
  const [isNavSticky, setIsNavSticky] = useState(false);
  const intersectingSections = useRef(new Set<string>());

  // One scrollspy observer; nav height is written to the same CSS custom property
  // scroll-margin-top uses so JS and CSS offsets stay in sync.
  useEffect(() => {
    // Paragon Nav does not forward refs; this page renders one sticky panel.
    const nav = document.querySelector<HTMLElement>('.pathway-detail-nav');
    const page = document.querySelector<HTMLElement>('.pathway-detail-page');
    const sections = SECTION_NAV_ITEMS
      .map(({ id }) => document.getElementById(id))
      .filter((section): section is HTMLElement => section !== null);
    if (!nav || !page || sections.length === 0) {
      return undefined;
    }

    let stickyBoundary = 0;
    let observer: IntersectionObserver | undefined;

    // Zero layout (jsdom/prerender) keeps the stylesheet fallback.
    const measureBoundary = () => {
      const { height } = nav.getBoundingClientRect();
      if (height > 0) {
        page.style.setProperty('--pathway-detail-nav-height', `${height}px`);
        return height;
      }

      const cssHeight = parseFloat(getComputedStyle(page).getPropertyValue('--pathway-detail-nav-height'));
      return Number.isFinite(cssHeight) ? cssHeight : 0;
    };

    const prepareInitialDeepLink = (): boolean => {
      // Capture before aligning may clear pendingTargetId.
      const skipFirstHashSync = deepLink.current.awaitingFirstObservation
        || deepLink.current.pendingTargetId !== null;

      const targetId = deepLink.current.pendingTargetId;
      if (!targetId) {
        return skipFirstHashSync;
      }

      const target = document.getElementById(targetId);
      if (!target) {
        deepLink.current.pendingTargetId = null;
        return skipFirstHashSync;
      }

      const { lastAlignedNavHeight } = deepLink.current;
      if (lastAlignedNavHeight === null || stickyBoundary > lastAlignedNavHeight) {
        // Uses scroll-margin-top from this same measurement.
        target.scrollIntoView?.({ block: 'start', behavior: 'instant' });
        deepLink.current.lastAlignedNavHeight = stickyBoundary;
      }

      // Wait for the taller pinned-summary pass before settling.
      const waitingForStickySummary = isPinned(nav) && !isNavSticky;
      if (!waitingForStickySummary) {
        deepLink.current.pendingTargetId = null;
      }

      return skipFirstHashSync;
    };

    const observeSections = () => {
      // Rebuilt observer replays initial entries; drop stale ids first.
      intersectingSections.current.clear();
      stickyBoundary = measureBoundary();
      observer?.disconnect();
      let skipFirstHashSync = prepareInitialDeepLink();
      observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            intersectingSections.current.add(entry.target.id);
          } else {
            intersectingSections.current.delete(entry.target.id);
          }
        });

        // Clamped scroll can leave About nearest; keep the requested hash on first delivery.
        if (skipFirstHashSync) {
          skipFirstHashSync = false;
          deepLink.current.awaitingFirstObservation = false;
          return;
        }

        // Pick the section nearest the sticky boundary; strict < keeps the first on ties.
        // Read live geometry because entry.boundingClientRect is stale between callbacks.
        let nearestId: string | undefined;
        let nearestDistance = Infinity;
        SECTION_NAV_ITEMS.forEach(({ id }) => {
          if (!intersectingSections.current.has(id)) {
            return;
          }
          const section = document.getElementById(id);
          if (!section) {
            return;
          }
          const distance = Math.abs(section.getBoundingClientRect().top - stickyBoundary);
          if (distance < nearestDistance) {
            nearestId = id;
            nearestDistance = distance;
          }
        });
        // Keep current section active while none intersect (e.g. footer).
        if (nearestId) {
          replaceHash(nearestId);
          setActiveHash(`#${nearestId}`);
        }
      }, { rootMargin: `-${stickyBoundary}px 0px 0px 0px` });
      sections.forEach((section) => observer?.observe(section));
    };

    observeSections();

    // Rebuild only when measured height changes (breakpoint stacking, font load).
    const handleResize = () => {
      const { height } = nav.getBoundingClientRect();
      if (height > 0 && Math.abs(height - stickyBoundary) >= 1) {
        observeSections();
      }
    };
    window.addEventListener('resize', handleResize);

    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', handleResize);
    };
    // Sticky summary toggles change nav height; re-measure on each sticky change.
  }, [isNavSticky]);

  useEffect(() => {
    const nav = document.querySelector<HTMLElement>('.pathway-detail-nav');
    if (!nav) {
      return undefined;
    }

    const updateStuck = () => setIsNavSticky(isPinned(nav));

    updateStuck();
    window.addEventListener('scroll', updateStuck, { passive: true });
    window.addEventListener('resize', updateStuck);

    return () => {
      window.removeEventListener('scroll', updateStuck);
      window.removeEventListener('resize', updateStuck);
    };
  }, []);

  // Real fragment navigation: assign hash before state so the render reads it.
  const selectSection = (sectionId: string) => {
    const hash = `#${sectionId}`;
    if (window.location.hash !== hash) {
      window.location.hash = hash;
    }
    setActiveHash(hash);
  };

  return { activeSection, isNavSticky, selectSection };
};
