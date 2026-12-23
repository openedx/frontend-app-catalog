import type { Icon } from '@openedx/paragon';

export type ShareTarget =
  | { kind: 'current-page' }
  | { kind: 'url'; href: string }
  | { kind: 'hidden' };

export interface ShareLink {
  id: string;
  destination: string;
  icon: typeof Icon;
  screenReaderText: string;
}

export interface ShareCopy {
  twitterLabel: string;
  facebookLabel: string;
  emailLabel: string;
  twitterText: (url: string) => string;
  /** Carries no URL. */
  emailSubject: string;
  emailBody: (url: string) => string;
}
