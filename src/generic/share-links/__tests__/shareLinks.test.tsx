import { render, screen, within } from '@testing-library/react';
import { IntlProvider, getSiteConfig, setSiteConfig } from '@openedx/frontend-base';
import {
  BsFacebook as BsFacebookIcon,
  BsTwitterX as BsTwitterXIcon,
  Email as EmailIcon,
} from '@openedx/paragon/icons';

import { ShareLinks, getShareLinks, resolveShareTarget } from '..';
import type { ShareCopy, ShareLink } from '..';

// Paragon's link and icon read intl; getShareLinks does not.
const renderLinks = (links: ShareLink[]) => render(
  <IntlProvider locale="en"><ShareLinks links={links} /></IntlProvider>,
);

const realSiteConfig = getSiteConfig();

const makeCopy = (): ShareCopy => ({
  twitterLabel: 'Tweet that you enrolled',
  facebookLabel: 'Post a Facebook message',
  emailLabel: 'Email someone',
  twitterText: jest.fn((url: string) => `Look at this course ${url} now!`),
  emailSubject: 'Subject & more',
  emailBody: jest.fn((url: string) => `I enrolled, see ${url}`),
});

describe('share-links', () => {
  it('renders the share links in order with encoded destinations', () => {
    const href = 'https://example.com/courses/1/about?a=1&b=2';
    const copy = makeCopy();
    const links = getShareLinks(copy, { kind: 'url', href });
    const destinations = [
      `https://twitter.com/intent/tweet?text=${encodeURIComponent(`Look at this course ${href} now!`)}`,
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(href)}`,
      `mailto:?subject=${encodeURIComponent(copy.emailSubject)}&body=${encodeURIComponent(`I enrolled, see ${href}`)}`,
    ];

    expect(links.map((link) => link.id)).toEqual(['twitter', 'facebook', 'email']);
    expect(links.map((link) => link.icon)).toEqual([BsTwitterXIcon, BsFacebookIcon, EmailIcon]);
    expect(links.map((link) => link.screenReaderText)).toEqual([
      copy.twitterLabel, copy.facebookLabel, copy.emailLabel,
    ]);

    renderLinks(links);
    const anchors = screen.getAllByRole('link');
    expect(anchors).toHaveLength(3);
    anchors.forEach((anchor, index) => {
      expect(anchor).toHaveAttribute('href', destinations[index]);
      expect(within(anchor).getByText(links[index].screenReaderText)).toBeInTheDocument();
    });
  });

  it('renders nothing when sharing is hidden and skips copy callbacks', () => {
    const copy = makeCopy();
    const links = getShareLinks(copy, { kind: 'hidden' });

    expect(links).toEqual([]);
    expect(copy.twitterText).not.toHaveBeenCalled();
    expect(copy.emailBody).not.toHaveBeenCalled();

    const { container } = renderLinks(links);
    expect(container).toBeEmptyDOMElement();
  });

  it.each([
    'javascript:alert(1)',
    'data:text/html,<b>x</b>',
    'ftp://example.com/x',
    'http://[bad',
    '/catalog/courses/1/about',
  ])('hides sharing for an invalid share URL: %s', (href) => {
    const copy = makeCopy();

    expect(getShareLinks(copy, { kind: 'url', href })).toEqual([]);
    expect(copy.twitterText).not.toHaveBeenCalled();
    expect(copy.emailBody).not.toHaveBeenCalled();
  });

  it('hides sharing when the current page URL is unusable or missing', () => {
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

  describe('resolveShareTarget', () => {
    afterEach(() => {
      setSiteConfig(realSiteConfig);
    });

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
});
