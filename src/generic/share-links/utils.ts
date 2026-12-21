import {
  BsFacebook as BsFacebookIcon,
  BsTwitterX as BsTwitterXIcon,
  Email as EmailIcon,
} from '@openedx/paragon/icons';

import type { ShareCopy, ShareLink, ShareTarget } from './types';

const twitterDestination = (text: string) => `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
const facebookDestination = (url: string) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
const emailDestination = (subject: string, body: string) => `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

/**
 * A usable target is a well-formed absolute http(s) URL; anything else (another
 * scheme, malformed text, or a path that is not absolute on its own) returns
 * null so the caller hides sharing instead of pointing somewhere wrong.
 */
const toAbsoluteHttpUrl = (value: string): string | null => {
  try {
    const resolved = new URL(value);
    return resolved.protocol === 'http:' || resolved.protocol === 'https:' ? resolved.href : null;
  } catch {
    return null;
  }
};

/** Default target: share the page the sidebar is rendered on. */
export const CURRENT_PAGE_SHARE_TARGET: ShareTarget = { kind: 'current-page' };

/**
 * The href to share, read fresh on every call so a hash-syncing host is
 * reflected, and validated again here so a hand-built target cannot smuggle in
 * an unusable href. Null hides sharing: a hidden target, no location, a
 * non-http(s) location and an empty location are all unusable.
 */
const resolveHref = (target: ShareTarget): string | null => {
  if (target.kind === 'url') {
    return toAbsoluteHttpUrl(target.href);
  }

  if (target.kind === 'current-page') {
    return toAbsoluteHttpUrl(typeof window === 'undefined' ? '' : window.location.href);
  }

  return null;
};

/**
 * Builds the share controls in the canonical order: X/Twitter, Facebook,
 * email. Copy callbacks are only invoked when there is something to share.
 */
export const getShareLinks = (copy: ShareCopy, target: ShareTarget): ShareLink[] => {
  const href = resolveHref(target);
  if (!href) {
    return [];
  }

  return [
    {
      id: 'twitter',
      destination: twitterDestination(copy.twitterText(href)),
      icon: BsTwitterXIcon,
      screenReaderText: copy.twitterLabel,
    },
    {
      id: 'facebook',
      destination: facebookDestination(href),
      icon: BsFacebookIcon,
      screenReaderText: copy.facebookLabel,
    },
    {
      id: 'email',
      destination: emailDestination(copy.emailSubject, copy.emailBody(href)),
      icon: EmailIcon,
      screenReaderText: copy.emailLabel,
    },
  ];
};
