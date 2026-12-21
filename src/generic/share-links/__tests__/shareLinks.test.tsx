import { render, screen, within } from '@testing-library/react';
import { IntlProvider } from '@openedx/frontend-base';
import {
  BsFacebook as BsFacebookIcon,
  BsTwitterX as BsTwitterXIcon,
  Email as EmailIcon,
} from '@openedx/paragon/icons';

import { ShareLinks, getShareLinks } from '..';
import type { ShareCopy } from '..';

/** Paragon's link and icon read intl; the Module's own functions do not. */
const renderLinks = (links: Parameters<typeof ShareLinks>[0]['links']) => render(
  <IntlProvider locale="en"><ShareLinks links={links} /></IntlProvider>,
);

const makeCopy = (): ShareCopy => ({
  twitterLabel: 'Tweet that you enrolled',
  facebookLabel: 'Post a Facebook message',
  emailLabel: 'Email someone',
  twitterText: jest.fn((url: string) => `Look at this course ${url} now!`),
  emailSubject: 'Subject & more',
  emailBody: jest.fn((url: string) => `I enrolled, see ${url}`),
});

describe('share-links', () => {
  it('builds and renders canonical links with exact encoded destinations', () => {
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

  it('hides sharing and renders nothing without invoking copy callbacks', () => {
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
