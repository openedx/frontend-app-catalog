import { getSiteConfig } from '@openedx/frontend-base';
import {
  BsFacebook as BsFacebookIcon,
  BsTwitterX as BsTwitterXIcon,
  Email as EmailIcon,
} from '@openedx/paragon/icons';

import type { ShareCopy, ShareLink, ShareTarget } from './types';

const twitterDestination = (text: string) => `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
const facebookDestination = (url: string) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
const emailDestination = (subject: string, body: string) => `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

const toAbsoluteHttpUrl = (value: string): string | null => {
  try {
    const resolved = new URL(value);
    return resolved.protocol === 'http:' || resolved.protocol === 'https:' ? resolved.href : null;
  } catch {
    return null;
  }
};

export const CURRENT_PAGE_SHARE_TARGET: ShareTarget = { kind: 'current-page' };

export const resolveShareTarget = (shareUrl?: string | null): ShareTarget => {
  if (shareUrl === undefined) {
    return CURRENT_PAGE_SHARE_TARGET;
  }

  const candidate = shareUrl?.trim() ?? '';
  // Rejected before anything else: resolved against the site base URL this
  // would become an absolute URL on another host.
  if (candidate.startsWith('//')) {
    return { kind: 'hidden' };
  }

  if (/^https?:\/\//i.test(candidate)) {
    const absolute = toAbsoluteHttpUrl(candidate);
    return absolute ? { kind: 'url', href: absolute } : { kind: 'hidden' };
  }

  // Only site-relative shapes resolve; free text is not a route.
  if (!/^(\/|\.\/|\.\.\/)/.test(candidate)) {
    return { kind: 'hidden' };
  }

  try {
    const base = new URL(getSiteConfig().baseUrl);
    const resolved = new URL(candidate, base);
    // Path parsing folds "\" into "/", so a relative-looking candidate such as
    // "/\evil.com" can name another host. Same origin only here; explicit absolute
    // http(s) URLs are handled above and stay external.
    if (resolved.origin !== base.origin) {
      return { kind: 'hidden' };
    }

    const relative = toAbsoluteHttpUrl(resolved.href);
    return relative ? { kind: 'url', href: relative } : { kind: 'hidden' };
  } catch {
    return { kind: 'hidden' };
  }
};

const resolveHref = (target: ShareTarget): string | null => {
  if (target.kind === 'url') {
    return toAbsoluteHttpUrl(target.href);
  }

  if (target.kind === 'current-page') {
    // Read the URL on every call so hash updates between renders are picked up.
    return toAbsoluteHttpUrl(typeof window === 'undefined' ? '' : window.location.href);
  }

  return null;
};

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
