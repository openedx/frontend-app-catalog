import { render, screen, within } from '@testing-library/react';
import { IntlProvider, getSiteConfig, setSiteConfig } from '@openedx/frontend-base';
import {
  BsFacebook as BsFacebookIcon,
  BsTwitterX as BsTwitterXIcon,
  Email as EmailIcon,
} from '@openedx/paragon/icons';

import { ShareLinks, getShareLinks, resolveShareTarget } from '..';
import type { ShareCopy } from '..';

/** Paragon's link and icon read intl; the Module's own functions do not. */
const renderLinks = (links: Parameters<typeof ShareLinks>[0]['links']) => render(
  <IntlProvider locale="en"><ShareLinks links={links} /></IntlProvider>,
);

const realSiteConfig = getSiteConfig();

const makeCopy = (overrides: Partial<ShareCopy> = {}): ShareCopy => ({
  twitterLabel: 'Tweet that you enrolled',
  facebookLabel: 'Post a Facebook message',
  emailLabel: 'Email someone',
  twitterText: jest.fn((url: string) => `Look at this course ${url} now!`),
  emailSubject: 'A course for you',
  emailBody: jest.fn((url: string) => `I enrolled, see ${url}`),
  ...overrides,
});

describe('share-links', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/catalog/courses/course-1/about');
  });

  afterEach(() => {
    setSiteConfig(realSiteConfig);
  });

  describe('getShareLinks', () => {
    it('builds the three links in canonical order with stable ids and icons', () => {
      const copy = makeCopy();
      const links = getShareLinks(copy, { kind: 'current-page' });

      expect(links.map((link) => link.id)).toEqual(['twitter', 'facebook', 'email']);
      expect(links.map((link) => link.icon)).toEqual([BsTwitterXIcon, BsFacebookIcon, EmailIcon]);
      expect(links.map((link) => link.screenReaderText)).toEqual([
        copy.twitterLabel, copy.facebookLabel, copy.emailLabel,
      ]);
    });

    it('encodes each interpolated value exactly once from the same resolved url', () => {
      const href = 'https://example.com/courses/1/about?a=1&b=2';
      const copy = makeCopy({ emailSubject: 'Subject & more' });

      const [twitter, facebook, email] = getShareLinks(copy, { kind: 'url', href });

      expect(twitter.destination).toBe(
        `https://twitter.com/intent/tweet?text=${encodeURIComponent(`Look at this course ${href} now!`)}`,
      );
      expect(facebook.destination).toBe(
        `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(href)}`,
      );
      expect(email.destination).toBe(
        `mailto:?subject=${encodeURIComponent('Subject & more')}&body=${encodeURIComponent(`I enrolled, see ${href}`)}`,
      );

      // Decoding returns the original copy, so nothing was encoded twice.
      expect(new URL(twitter.destination).searchParams.get('text')).toBe(`Look at this course ${href} now!`);
      expect(new URL(facebook.destination).searchParams.get('u')).toBe(href);
      expect(new URL(email.destination).searchParams.get('subject')).toBe('Subject & more');
      expect(new URL(email.destination).searchParams.get('body')).toBe(`I enrolled, see ${href}`);
      expect(copy.twitterText).toHaveBeenCalledWith(href);
      expect(copy.emailBody).toHaveBeenCalledWith(href);
    });

    it('reads the current page fresh on every call, including the hash', () => {
      const copy = makeCopy();
      const facebookHref = (links: ReturnType<typeof getShareLinks>) => new URL(links[1].destination)
        .searchParams.get('u');

      const first = getShareLinks(copy, { kind: 'current-page' });
      expect(facebookHref(first)).toBe(window.location.href);

      window.history.replaceState(null, '', '/catalog/courses/course-1/about#credentials');
      const second = getShareLinks(copy, { kind: 'current-page' });

      expect(facebookHref(second)).toBe(window.location.href);
      expect(facebookHref(second)).toContain('#credentials');
      expect(facebookHref(second)).not.toBe(facebookHref(first));
      expect(new URL(second[0].destination).searchParams.get('text')).toContain('#credentials');
    });

    it('hides sharing without invoking any copy callback', () => {
      const copy = makeCopy();

      expect(getShareLinks(copy, { kind: 'hidden' })).toEqual([]);
      expect(copy.twitterText).not.toHaveBeenCalled();
      expect(copy.emailBody).not.toHaveBeenCalled();
    });

    it.each([
      'javascript:alert(1)',
      'data:text/html,<b>x</b>',
      'ftp://example.com/x',
      'http://[bad',
      '/catalog/courses/1/about',
    ])('hides a hand-built union href that is not an absolute http(s) URL: %s', (href) => {
      const copy = makeCopy();

      expect(getShareLinks(copy, { kind: 'url', href })).toEqual([]);
      expect(copy.twitterText).not.toHaveBeenCalled();
      expect(copy.emailBody).not.toHaveBeenCalled();
    });

    it('hides sharing when the live location is not http(s) or absent', () => {
      const copy = makeCopy();
      const locationDescriptor = Object.getOwnPropertyDescriptor(window, 'location');
      const windowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');

      Object.defineProperty(window, 'location', { value: { href: 'ftp://example.com/x' }, configurable: true });
      try {
        expect(getShareLinks(copy, { kind: 'current-page' })).toEqual([]);
      } finally {
        if (locationDescriptor) {
          Object.defineProperty(window, 'location', locationDescriptor);
        }
      }

      Object.defineProperty(globalThis, 'window', { value: undefined, configurable: true });
      try {
        expect(getShareLinks(copy, { kind: 'current-page' })).toEqual([]);
      } finally {
        if (windowDescriptor) {
          Object.defineProperty(globalThis, 'window', windowDescriptor);
        }
      }
    });
  });

  describe('resolveShareTarget', () => {
    it('treats an omitted target as the current page', () => {
      expect(resolveShareTarget()).toEqual({ kind: 'current-page' });
      expect(resolveShareTarget(undefined)).toEqual({ kind: 'current-page' });
    });

    it('accepts absolute http(s) URLs, including external ones', () => {
      expect(resolveShareTarget('https://example.com/courses/1/about'))
        .toEqual({ kind: 'url', href: 'https://example.com/courses/1/about' });
      expect(resolveShareTarget('https://other.example/courses/1'))
        .toEqual({ kind: 'url', href: 'https://other.example/courses/1' });
    });

    it('resolves site-relative paths against the site base URL', () => {
      ['/catalog/courses/1/about', '/', './courses/1', '../courses/1'].forEach((value) => {
        expect(resolveShareTarget(value)).toEqual({
          kind: 'url',
          href: new URL(value, getSiteConfig().baseUrl).href,
        });
      });
    });

    it('drops tab and newline characters from a site path without changing the host', () => {
      expect(resolveShareTarget('/catalog/courses/1\n/about')).toEqual({
        kind: 'url',
        href: new URL('/catalog/courses/1/about', getSiteConfig().baseUrl).href,
      });
    });

    it.each([
      ['a backslash host', '/\\evil.com/course'],
      ['a tab-folded host', '/\t/evil.com'],
      ['a newline-folded host', '/\n/evil.com'],
    ])('hides a relative path that folds into another host (%s)', (_label, value) => {
      expect(resolveShareTarget(value)).toEqual({ kind: 'hidden' });
    });

    it.each([
      ['a non-http base URL', 'ftp://files.example.com'],
      ['an empty base URL', ''],
    ])('hides a site-relative path when the base URL is %s', (_label, baseUrl) => {
      setSiteConfig({ ...realSiteConfig, baseUrl });

      expect(resolveShareTarget('/catalog/courses/1/about')).toEqual({ kind: 'hidden' });
    });

    it.each([
      ['null', null],
      ['an empty string', ''],
      ['blank text', '   '],
      ['a bare hash', '#'],
      ['free text', 'garbage'],
      ['a javascript URL', 'javascript:alert(1)'],
      ['a data URL', 'data:text/html,<b>x</b>'],
      ['a non-http scheme', 'ftp://example.com/x'],
      ['a malformed absolute URL', 'http://[bad'],
      ['a protocol-relative URL', '//other.example/courses/1'],
      ['an absolute URL with an embedded tab', 'https:\t//external.example/x'],
    ])('hides sharing for %s', (_label, value) => {
      expect(resolveShareTarget(value)).toEqual({ kind: 'hidden' });
    });
  });

  describe('ShareLinks', () => {
    it('renders one labelled link per share control', () => {
      const copy = makeCopy();
      const links = getShareLinks(copy, { kind: 'url', href: 'https://example.com/x' });

      renderLinks(links);

      const anchors = screen.getAllByRole('link');
      expect(anchors).toHaveLength(3);
      expect(within(anchors[0]).getByText(copy.twitterLabel)).toBeInTheDocument();
      expect(within(anchors[1]).getByText(copy.facebookLabel)).toBeInTheDocument();
      expect(within(anchors[2]).getByText(copy.emailLabel)).toBeInTheDocument();
      anchors.forEach((anchor, index) => {
        expect(anchor).toHaveAttribute('href', links[index].destination);
      });
    });

    it('renders nothing when there is nothing to share', () => {
      const links = getShareLinks(makeCopy(), { kind: 'hidden' });

      const { container } = renderLinks(links);

      expect(container).toBeEmptyDOMElement();
    });
  });
});
