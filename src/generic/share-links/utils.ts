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
