import { useState } from 'react';
import {
  MemoryRouter, Route, Routes, useNavigate,
} from 'react-router-dom';
import {
  act, fireEvent, render as rtlRender, renderHook, screen, waitFor, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { getSiteConfig, IntlProvider } from '@openedx/frontend-base';
import { mockPathwayDetailData } from '@src/__mocks__';
import placeholderImage from '@src/assets/images/placeholder-image.svg';
import { getStringConfig } from '@src/config';

import { PathwayAboutSection } from './PathwayAboutSection';
import PathwayDetailPage from './PathwayDetailPage';
import { PathwayNavigation } from './PathwayNavigation';
import { usePathwayNavigation } from './hooks/usePathwayNavigation';
import { INITIAL_VISIBLE_COUNT } from './sections';
import { fetchPathwayDetail } from './data/api';
import messages from './messages';
import type { PathwayCourse } from './types';

let mockIsEnrolled: boolean | undefined;

/** `null` renders the pathway without its optional certificate label. */
let mockCertificateLabel: string | null | undefined;

/** `null` renders the pathway without its start date; any string is passed through verbatim. */
let mockStart: string | null | undefined;

jest.mock('./data/api', () => ({
  ...jest.requireActual('./data/api'),
  fetchPathwayDetail: jest.fn(),
}));

const mockFetchPathwayDetail = fetchPathwayDetail as jest.Mock;

/** Shared sample record with per-test enrollment/certificate/start variants applied. */
const pathwayFor = (pathwayId: string) => {
  const { certificateLabel, start, ...rest } = mockPathwayDetailData;
  const label = mockCertificateLabel === undefined ? certificateLabel : mockCertificateLabel;
  const startValue = mockStart === undefined ? start : mockStart;
  return {
    ...rest,
    id: pathwayId,
    ...(mockIsEnrolled === undefined ? {} : { isEnrolled: mockIsEnrolled }),
    ...(label ? { certificateLabel: label } : {}),
    ...(startValue ? { start: startValue } : {}),
  };
};

const getSection = (heading: string) => (
  screen.getByRole('heading', { name: heading }).closest('section') as HTMLElement
);

type SectionId = 'about' | 'credentials';
const sectionLink = (section: SectionId) => screen.getByRole('link', {
  name: (section === 'about' ? messages.aboutNavLink : messages.credentialsNavLink).defaultMessage,
});

const expectCurrentSection = (section: SectionId) => {
  expect(sectionLink(section)).toHaveAttribute('aria-current', 'location');
  expect(sectionLink(section === 'about' ? 'credentials' : 'about')).not.toHaveAttribute('aria-current');
};

/** The fixture's featured certificate label. */
const featuredCertificateLabel = mockPathwayDetailData.certificateLabel as string;

/** A credential's secondary line; the fixture stores only the course name. */
const credentialCourseTitle = (courseTitle: string) => (
  messages.credentialCourseTitle.defaultMessage.replace('{title}', courseTitle)
);

/** The page URL each share destination carries, decoded from its own encoding. */
const decodedShareUrls = (): string[] => {
  const { name } = mockPathwayDetailData;
  const shareGroup = screen.getByRole('group', { name: messages.shareHeading.defaultMessage });
  expect(within(shareGroup).getAllByRole('link')).toHaveLength(3);
  const linkFor = (label: string) => new URL(
    within(shareGroup).getByRole('link', { name: label }).getAttribute('href') ?? '',
  );

  const twitter = linkFor(messages.shareTwitterLabel.defaultMessage);
  const facebook = linkFor(messages.shareFacebookLabel.defaultMessage);
  const email = linkFor(messages.shareEmailLabel.defaultMessage);

  expect(twitter.host).toBe('twitter.com');
  expect(facebook.host).toBe('www.facebook.com');
  expect(email.protocol).toBe('mailto:');

  return [
    (twitter.searchParams.get('text') ?? '').replace(`Check out the ${name} pathway: `, ''),
    facebook.searchParams.get('u') ?? '',
    (email.searchParams.get('body') ?? '').replace(
      `I found the ${name} pathway and thought you might be interested: `,
      '',
    ),
  ];
};

const expectShareUrlsOnCurrentAddress = () => {
  const current = window.location.href;
  expect(decodedShareUrls()).toEqual([current, current, current]);
};

const PathwayDetailPageWithQuery = ({ queryClient }: { queryClient?: QueryClient }) => {
  // A client per render: a shared cache would let a later test skip the fetch.
  const [renderClient] = useState(() => new QueryClient({
    defaultOptions: { queries: { retry: false } },
  }));
  return (
    <QueryClientProvider client={queryClient ?? renderClient}>
      <PathwayDetailPage />
    </QueryClientProvider>
  );
};

/** Renders the page on the fixture route without waiting, to observe loading and failure states. */
const renderPathwayDetailPageWithoutWaiting = (queryClient?: QueryClient) => rtlRender(
  <IntlProvider locale="en">
    <MemoryRouter initialEntries={[`/catalog/pathways/${mockPathwayDetailData.id}`]}>
      <Routes>
        <Route
          path="/catalog/pathways/:pathwayId"
          element={<PathwayDetailPageWithQuery queryClient={queryClient} />}
        />
      </Routes>
    </MemoryRouter>
  </IntlProvider>,
);

/** Renders on the fixture route and waits for the fetched record. */
const renderPathwayDetailPage = async (queryClient?: QueryClient) => {
  const view = renderPathwayDetailPageWithoutWaiting(queryClient);
  // Scoped to this render: a still-mounted earlier view would answer for it.
  await within(view.container).findByRole('heading', { level: 1, name: mockPathwayDetailData.name });
  return view;
};

const SWITCH_LABEL = 'open the other pathway';

/**
 * In-app route switch for cached pathways: the button navigates to another id on
 * the same route, so the route element keeps its identity and only the page's
 * keyed subtree can reset what the sections had expanded.
 */
const PathwaySwitchHarness = ({ queryClient, toId }: { queryClient: QueryClient; toId: string }) => {
  const navigate = useNavigate();
  return (
    <QueryClientProvider client={queryClient}>
      <button type="button" onClick={() => navigate(`/catalog/pathways/${toId}`)}>{SWITCH_LABEL}</button>
      <Routes>
        <Route path="/catalog/pathways/:pathwayId" element={<PathwayDetailPage />} />
      </Routes>
    </QueryClientProvider>
  );
};

const renderCachedPathwaySwitch = (queryClient: QueryClient, fromId: string, toId: string) => rtlRender(
  <IntlProvider locale="en">
    <MemoryRouter initialEntries={[`/catalog/pathways/${fromId}`]}>
      <PathwaySwitchHarness queryClient={queryClient} toId={toId} />
    </MemoryRouter>
  </IntlProvider>,
);

/** Records observer instances so tests can drive callbacks with crafted entries. */
class MockIntersectionObserver {
  callback: IntersectionObserverCallback;

  options: IntersectionObserverInit;

  observe = jest.fn();

  unobserve = jest.fn();

  disconnect = jest.fn();

  static instances: MockIntersectionObserver[] = [];

  constructor(callback: IntersectionObserverCallback, options: IntersectionObserverInit) {
    this.callback = callback;
    this.options = options;
    MockIntersectionObserver.instances.push(this);
  }
}

const getObserver = () => (
  MockIntersectionObserver.instances[MockIntersectionObserver.instances.length - 1]
);

// jsdom cannot resolve stylesheet custom properties; emulate the fallback value.
const mockNavHeight = (height: string) => {
  const realGetComputedStyle = window.getComputedStyle.bind(window);
  const mockGetComputedStyle: typeof window.getComputedStyle = (
    element: Element,
    pseudoElement?: string | null,
  ) => {
    const style = realGetComputedStyle(element, pseudoElement);
    if ((element as HTMLElement).classList?.contains('pathway-detail-page')) {
      const getPropertyValue = style.getPropertyValue.bind(style);
      style.getPropertyValue = (property: string) => (
        property === '--pathway-detail-nav-height' ? height : getPropertyValue(property)
      );
    }
    return style;
  };
  jest.spyOn(window, 'getComputedStyle').mockImplementation(mockGetComputedStyle);
};

// The page reads live geometry, so position sections instead of baking stale entries.
const setSectionTop = (target: HTMLElement, top: number) => {
  jest.spyOn(target, 'getBoundingClientRect').mockReturnValue({ top } as DOMRect);
};

const makeEntry = (target: HTMLElement, isIntersecting: boolean): IntersectionObserverEntry => ({
  target,
  isIntersecting,
} as unknown as IntersectionObserverEntry);

const fireIntersections = (...entries: IntersectionObserverEntry[]) => {
  const observer = getObserver();
  act(() => observer.callback(entries, observer as unknown as IntersectionObserver));
};

const installScrollIntoViewMock = () => {
  const scrollIntoView = jest.fn();
  const originalScrollIntoView = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');
  Object.defineProperty(Element.prototype, 'scrollIntoView', {
    configurable: true,
    writable: true,
    value: scrollIntoView,
  });
  const restore = () => {
    if (originalScrollIntoView) {
      Object.defineProperty(Element.prototype, 'scrollIntoView', originalScrollIntoView);
    } else {
      Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
    }
  };
  return { scrollIntoView, restore };
};

describe('PathwayDetailPage', () => {
  beforeEach(() => {
    mockFetchPathwayDetail.mockReset();
    mockFetchPathwayDetail.mockImplementation((pathwayId: string) => Promise.resolve(
      pathwayId.trim() ? pathwayFor(pathwayId) : null,
    ));
    mockIsEnrolled = undefined;
    mockCertificateLabel = undefined;
    mockStart = undefined;
    window.history.replaceState(null, '', `/catalog/pathways/${mockPathwayDetailData.id}`);
    MockIntersectionObserver.instances = [];
    Object.defineProperty(globalThis, 'IntersectionObserver', {
      writable: true,
      value: MockIntersectionObserver,
    });
  });

  it('sets the document title to the pathway name and the configured site name', async () => {
    await renderPathwayDetailPage();

    await waitFor(() => {
      expect(document.title).toBe(
        messages.pageTitle.defaultMessage
          .replace('{pathwayName}', mockPathwayDetailData.name)
          .replace('{siteName}', getSiteConfig().siteName),
      );
    });
  });

  it('renders the not-found page and keeps navigation inert without a usable pathway id', () => {
    const address = window.location.href;
    const { unmount } = rtlRender(
      <IntlProvider locale="en">
        <MemoryRouter initialEntries={['/catalog/pathways']}>
          <Routes>
            <Route path="/catalog/pathways" element={<PathwayDetailPageWithQuery />} />
          </Routes>
        </MemoryRouter>
      </IntlProvider>,
    );

    expect(screen.getByTestId('not-found-page')).toHaveTextContent(messages.notFound.defaultMessage);
    // A route with no id never starts a query, so nothing is fetched or pending.
    expect(mockFetchPathwayDetail).not.toHaveBeenCalled();
    expect(document.querySelector('.pathway-detail-nav')).not.toBeInTheDocument();
    // The hook exits before observing anything: there is no page layout to drive.
    expect(MockIntersectionObserver.instances).toHaveLength(0);
    // Navigation derives from the address; a route with no pathway never rewrites it.
    expect(window.location.href).toBe(address);
    unmount();

    rtlRender(
      <IntlProvider locale="en">
        <MemoryRouter initialEntries={['/catalog/pathways/%20%20']}>
          <Routes>
            <Route path="/catalog/pathways/:pathwayId" element={<PathwayDetailPageWithQuery />} />
          </Routes>
        </MemoryRouter>
      </IntlProvider>,
    );

    expect(screen.getByTestId('not-found-page')).toHaveTextContent(messages.notFound.defaultMessage);
    expect(mockFetchPathwayDetail).not.toHaveBeenCalled();
    expect(window.location.href).toBe(address);
  });

  it('renders the sample pathway record for the route pathway ID', async () => {
    await renderPathwayDetailPage();

    expect(mockFetchPathwayDetail).toHaveBeenCalledWith(mockPathwayDetailData.id);
    expect(screen.getByRole('heading', { level: 1, name: mockPathwayDetailData.name })).toBeInTheDocument();
    expect(screen.getByText(mockPathwayDetailData.organization)).toBeInTheDocument();
    expect(screen.getByText(mockPathwayDetailData.description)).toBeInTheDocument();
    expect(screen.getByText(messages.pathwayBadge.defaultMessage)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: mockPathwayDetailData.name })).toBeInTheDocument();

    [
      messages.aboutHeading,
      messages.credentialsHeading,
    ].forEach((message) => {
      expect(screen.getByRole('heading', { name: message.defaultMessage })).toBeInTheDocument();
    });

    const factsAside = screen.getByRole('complementary', { name: messages.factsAriaLabel.defaultMessage });
    expect(within(factsAside).getByRole('group', { name: messages.shareHeading.defaultMessage })).toBeInTheDocument();

    const sectionNav = screen.getByRole('navigation', { name: messages.sectionsNavLabel.defaultMessage });
    expect(within(sectionNav).getAllByRole('link')).toHaveLength(2);
    expect(sectionLink('about')).toHaveAttribute('href', '#about');
    expect(sectionLink('credentials')).toHaveAttribute('href', '#credentials');

    expect(screen.getByText(mockPathwayDetailData.facts[0].value)).toBeInTheDocument();

    const countPhrase = screen.getByText(`${mockPathwayDetailData.courses.length} courses`);
    expect(countPhrase.tagName).toBe('STRONG');
    expect(countPhrase.parentElement).toHaveTextContent(
      `Complete these ${mockPathwayDetailData.courses.length} courses in any order`,
    );

    // The intentionally removed sections stay absent.
    ['instructors', 'faqs', 'testimonials'].forEach((sectionId) => {
      expect(document.getElementById(sectionId)).not.toBeInTheDocument();
    });

    // Hero wiring: the fixture has no imageUrl, so the initial src comes from
    // resolveImageUrl's placeholder; a load error is replaced by it as well.
    const heroImage = screen.getByRole('img', { name: mockPathwayDetailData.name });
    expect(heroImage).toHaveAttribute('src', placeholderImage);
    heroImage.setAttribute('src', 'http://example.com/broken.jpg');
    fireEvent.error(heroImage);
    expect(heroImage).toHaveAttribute('src', placeholderImage);
  });

  it('renders an icon for every fact row', async () => {
    await renderPathwayDetailPage();

    const factsAside = screen.getByRole('complementary', { name: messages.factsAriaLabel.defaultMessage });
    mockPathwayDetailData.facts.forEach((fact) => {
      const iconRow = within(factsAside).getByText(fact.label).parentElement as HTMLElement;
      expect(iconRow.querySelector('svg')).toBeInTheDocument();
    });
  });

  it('bolds the count phrase in the singular plural branch too', () => {
    const oneCoursePathway = {
      ...mockPathwayDetailData,
      courses: [mockPathwayDetailData.courses[0]],
    };

    const { container } = rtlRender(
      <IntlProvider locale="en">
        <PathwayAboutSection pathway={oneCoursePathway} />
      </IntlProvider>,
    );

    const phrase = within(container).getByText('1 course');
    expect(phrase.tagName).toBe('STRONG');
    expect(phrase.parentElement).toHaveTextContent('Complete this 1 course in any order');
  });

  it('marks the initial navigation item from the URL before the observer runs', async () => {
    const { unmount } = await renderPathwayDetailPage();

    expect(sectionLink('about')).toHaveClass('active');
    expectCurrentSection('about');

    unmount();

    window.history.replaceState(null, '', '/catalog/pathways/pathway-1#credentials');
    await renderPathwayDetailPage();

    expect(sectionLink('credentials')).toHaveClass('active');
    expectCurrentSection('credentials');
  });

  it('keeps a single active tab when the scrollspy moves off a clicked section', async () => {
    await renderPathwayDetailPage();

    const aboutLink = sectionLink('about');
    const credentialsLink = sectionLink('credentials');
    const aboutSection = document.getElementById('about') as HTMLElement;
    const credentialsSection = document.getElementById('credentials') as HTMLElement;

    await userEvent.click(credentialsLink);
    expect(credentialsLink).toHaveClass('active');

    setSectionTop(aboutSection, 240);
    setSectionTop(credentialsSection, 900);
    fireIntersections(makeEntry(aboutSection, true), makeEntry(credentialsSection, true));

    expectCurrentSection('about');
    expect(aboutLink).toHaveClass('active');
    expect(credentialsLink).not.toHaveClass('active');
    const sectionNav = screen.getByRole('navigation', { name: messages.sectionsNavLabel.defaultMessage });
    expect(within(sectionNav).getAllByRole('link', { current: 'location' })).toHaveLength(1);
  });

  it('leaves a modified tab click to the browser instead of selecting the section', () => {
    const onSelectSection = jest.fn();
    rtlRender(
      <IntlProvider locale="en">
        <PathwayNavigation
          pathway={mockPathwayDetailData}
          activeSection="about"
          isNavSticky={false}
          onSelectSection={onSelectSection}
        />
      </IntlProvider>,
    );

    const aboutLink = screen.getByRole('link', { name: messages.aboutNavLink.defaultMessage });
    // A modified click opens or targets another context; the page must not hijack it.
    [{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }].forEach((init) => {
      fireEvent.click(aboutLink, init);
    });

    expect(onSelectSection).not.toHaveBeenCalled();

    // Positive control: the same link selects its section without a modifier.
    fireEvent.click(aboutLink);
    expect(onSelectSection).toHaveBeenCalledTimes(1);
    expect(onSelectSection).toHaveBeenCalledWith('about');
  });

  it('renders exactly one disabled pathway CTA, inside the hero, before the bar sticks', async () => {
    const { unmount } = await renderPathwayDetailPage();
    const heroActions = () => document.querySelector('.pathway-detail-hero-actions') as HTMLElement;

    const enrollButton = screen.getByRole('button', { name: messages.enrollNowBtn.defaultMessage });
    expect(enrollButton).toBeDisabled();
    expect(within(heroActions()).getByRole('button', { name: messages.enrollNowBtn.defaultMessage }))
      .toBe(enrollButton);
    expect(screen.queryByRole('button', { name: messages.viewPathwayBtn.defaultMessage })).not.toBeInTheDocument();

    unmount();
    mockIsEnrolled = true;
    await renderPathwayDetailPage();

    const viewButton = screen.getByRole('button', { name: messages.viewPathwayBtn.defaultMessage });
    expect(viewButton).toBeDisabled();
    expect(within(heroActions()).getByRole('button', { name: messages.viewPathwayBtn.defaultMessage }))
      .toBe(viewButton);
    expect(screen.queryByRole('button', { name: messages.enrollNowBtn.defaultMessage })).not.toBeInTheDocument();
  });

  it('reveals the sticky summary only while the bar is stuck', async () => {
    await renderPathwayDetailPage();

    const nav = document.querySelector('.pathway-detail-nav') as HTMLElement;
    const heroActions = document.querySelector('.pathway-detail-hero-actions') as HTMLElement;
    const { name } = mockPathwayDetailData;
    const startsOn = messages.startsOn.defaultMessage.replace('{date}', 'Mar 3');
    const stickySummary = () => nav.querySelector('.pathway-detail-nav-summary');

    expect(stickySummary()).not.toBeInTheDocument();
    expect(heroActions).not.toHaveAttribute('aria-hidden');
    expect(within(heroActions).queryByText(startsOn)).not.toBeInTheDocument();
    expect(within(nav).getAllByRole('link')).toHaveLength(2);

    jest.spyOn(nav, 'getBoundingClientRect').mockReturnValue({ top: -1, bottom: 148, height: 148 } as DOMRect);
    act(() => {
      window.dispatchEvent(new Event('scroll'));
    });

    const summary = stickySummary() as HTMLElement;
    expect(summary).toBeInTheDocument();
    expect(heroActions).toHaveAttribute('aria-hidden', 'true');
    expect(within(summary).getByRole('button', { name: messages.enrollNowBtn.defaultMessage })).toBeDisabled();
    expect(within(summary).getByText(name)).toBeInTheDocument();
    expect(within(summary).getByText(startsOn)).toBeInTheDocument();
    expect(within(summary).queryByRole('heading', { name })).not.toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);

    jest.spyOn(nav, 'getBoundingClientRect').mockReturnValue({ top: 40, bottom: 96, height: 56 } as DOMRect);
    act(() => {
      window.dispatchEvent(new Event('scroll'));
    });

    expect(stickySummary()).not.toBeInTheDocument();
    expect(heroActions).not.toHaveAttribute('aria-hidden');
    expect(screen.getByRole('button', { name: messages.enrollNowBtn.defaultMessage })).toBeDisabled();
    expect(within(heroActions).queryByText(startsOn)).not.toBeInTheDocument();
  });

  it('renders the CTA without a start label when the pathway start date is invalid', async () => {
    mockStart = 'not-a-date';
    await renderPathwayDetailPage();

    const heroActions = document.querySelector('.pathway-detail-hero-actions') as HTMLElement;

    expect(screen.getByRole('button', { name: messages.enrollNowBtn.defaultMessage })).toBeDisabled();
    expect(within(heroActions).queryByText(/^Starts /)).not.toBeInTheDocument();
  });

  it('renders an enrolled sticky summary without a start label when start is absent', async () => {
    mockIsEnrolled = true;
    mockStart = null;
    await renderPathwayDetailPage();

    const nav = document.querySelector('.pathway-detail-nav') as HTMLElement;
    jest.spyOn(nav, 'getBoundingClientRect').mockReturnValue({ top: -1, bottom: 148, height: 148 } as DOMRect);
    act(() => {
      window.dispatchEvent(new Event('scroll'));
    });

    const summary = nav.querySelector('.pathway-detail-nav-summary') as HTMLElement;
    expect(summary).toBeInTheDocument();
    expect(within(summary).getByRole('button', { name: messages.viewPathwayBtn.defaultMessage })).toBeDisabled();
    expect(within(summary).queryByText(/^Starts /)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: messages.enrollNowBtn.defaultMessage })).not.toBeInTheDocument();
  });

  it('shows 6 courses and credentials by default and expands each list independently', async () => {
    await renderPathwayDetailPage();

    const aboutSection = getSection(messages.aboutHeading.defaultMessage);
    const credentialsSection = getSection(messages.credentialsHeading.defaultMessage);
    const { courses, credentials } = mockPathwayDetailData;
    const lastVisibleCourse = courses[INITIAL_VISIBLE_COUNT - 1].title;
    const firstHiddenCourse = courses[INITIAL_VISIBLE_COUNT].title;
    const lastVisibleCredential = credentialCourseTitle(credentials[INITIAL_VISIBLE_COUNT - 1].courseTitle);
    const firstHiddenCredential = credentialCourseTitle(credentials[INITIAL_VISIBLE_COUNT].courseTitle);

    expect(within(aboutSection).getByText(lastVisibleCourse)).toBeInTheDocument();
    expect(within(aboutSection).queryByText(firstHiddenCourse)).not.toBeInTheDocument();
    expect(within(credentialsSection).getByText(lastVisibleCredential)).toBeInTheDocument();
    expect(within(credentialsSection).queryByText(firstHiddenCredential)).not.toBeInTheDocument();

    const coursesSeeMore = within(aboutSection).getByRole('button', { name: messages.seeMoreBtn.defaultMessage });
    await userEvent.click(coursesSeeMore);
    expect(within(aboutSection).getByText(courses[7].title)).toBeInTheDocument();
    expect(within(credentialsSection).queryByText(firstHiddenCredential)).not.toBeInTheDocument();

    await userEvent.click(within(credentialsSection).getByRole('button', { name: messages.seeMoreBtn.defaultMessage }));
    expect(within(credentialsSection).getByText(credentialCourseTitle(credentials[7].courseTitle))).toBeInTheDocument();
    expect(credentialsSection.querySelectorAll('.pathway-detail-featured-credential')).toHaveLength(1);
    expect(within(aboutSection).getByText(courses[7].title)).toBeInTheDocument();

    await userEvent.click(within(aboutSection).getByRole('button', { name: messages.seeLessBtn.defaultMessage }));
    expect(within(aboutSection).queryByText(firstHiddenCourse)).not.toBeInTheDocument();
    expect(within(credentialsSection).getByText(credentialCourseTitle(credentials[7].courseTitle))).toBeInTheDocument();

    await userEvent.click(within(credentialsSection).getByRole('button', { name: messages.seeLessBtn.defaultMessage }));
    expect(within(credentialsSection).queryByText(firstHiddenCredential)).not.toBeInTheDocument();
  });

  it('renders each course row from its structured duration, pace and credential count', async () => {
    await renderPathwayDetailPage();

    const aboutSection = getSection(messages.aboutHeading.defaultMessage);
    const { courses } = mockPathwayDetailData;
    const rowFor = (title: string) => (
      within(aboutSection).getByText(title).closest('.pathway-detail-course-title') as HTMLElement
    );
    const badgeCourse = courses.find((course) => course.credential.kind === 'badge') as PathwayCourse;
    const certificateCourse = courses.find(
      (course) => course.credential.kind === 'certificate',
    ) as PathwayCourse;

    // Duration and pace are their own fields, not segments of a parsed summary.
    [badgeCourse, certificateCourse].forEach((course) => {
      const row = rowFor(course.title);
      expect(within(row).getByText(course.duration)).toBeInTheDocument();
      expect(within(row).getByText(course.pace)).toBeInTheDocument();
    });

    // The count is described by the course's own credential kind.
    expect(within(rowFor(badgeCourse.title)).getByText('1 badge')).toBeInTheDocument();
    expect(within(rowFor(certificateCourse.title)).getByText('1 certificate')).toBeInTheDocument();
  });

  it('drives credential card copy from the credential kind', async () => {
    await renderPathwayDetailPage();

    const credentialsSection = getSection(messages.credentialsHeading.defaultMessage);
    const { credentials } = mockPathwayDetailData;
    const cardForCourse = (courseTitle: string) => (
      within(credentialsSection)
        .getByText(credentialCourseTitle(courseTitle))
        .closest('.pathway-detail-credential-card') as HTMLElement
    );

    credentials.slice(0, INITIAL_VISIBLE_COUNT).forEach((credential) => {
      const card = cardForCourse(credential.courseTitle);
      const expectedTitle = `${credential.kind === 'badge' ? 'Earn a badge' : 'Earn a certificate'} ${credential.rule}`;

      expect(within(card).getByText(expectedTitle)).toBeInTheDocument();
      expect(within(card).getByText(credentialCourseTitle(credential.courseTitle))).toBeInTheDocument();
    });
  });

  it('renders the featured pathway certificate first and outside the ordinary credential cards', async () => {
    await renderPathwayDetailPage();

    const credentialsSection = getSection(messages.credentialsHeading.defaultMessage);
    const grid = credentialsSection.querySelector('#pathway-credentials-list') as HTMLElement;
    const { name } = mockPathwayDetailData;
    const featured = grid.firstElementChild as HTMLElement;

    expect(credentialsSection.querySelectorAll('.pathway-detail-featured-credential')).toHaveLength(1);
    expect(within(featured).getByText(name)).toBeInTheDocument();
    expect(within(featured).getByText(featuredCertificateLabel)).toBeInTheDocument();
    expect(featured).not.toHaveClass('pathway-detail-credential-card');
  });

  it('omits the featured certificate when the pathway has no certificate label', async () => {
    mockCertificateLabel = null;
    await renderPathwayDetailPage();

    const credentialsSection = getSection(messages.credentialsHeading.defaultMessage);

    expect(credentialsSection.querySelector('.pathway-detail-featured-credential')).not.toBeInTheDocument();
    expect(credentialsSection.querySelectorAll('.pathway-detail-credential-card')).toHaveLength(INITIAL_VISIBLE_COUNT);
  });

  it('keeps course disclosures independent', async () => {
    await renderPathwayDetailPage();

    const aboutSection = getSection(messages.aboutHeading.defaultMessage);
    const { courses } = mockPathwayDetailData;

    const firstCourseTrigger = within(aboutSection).getByRole('button', {
      name: (name) => name.includes(courses[0].title),
    });
    const secondCourseTrigger = within(aboutSection).getByRole('button', {
      name: (name) => name.includes(courses[1].title),
    });
    const firstCourse = firstCourseTrigger.closest('.collapsible-card') as HTMLElement;
    const secondCourse = secondCourseTrigger.closest('.collapsible-card') as HTMLElement;
    expect(firstCourseTrigger).toHaveAttribute('aria-expanded', 'false');
    expect(secondCourseTrigger).toHaveAttribute('aria-expanded', 'false');
    expect(within(firstCourse).queryByText(courses[0].shortDescription)).not.toBeInTheDocument();

    await userEvent.click(firstCourseTrigger);
    expect(firstCourseTrigger).toHaveAttribute('aria-expanded', 'true');
    expect(secondCourseTrigger).toHaveAttribute('aria-expanded', 'false');
    expect(within(firstCourse).getByText(courses[0].shortDescription)).toBeVisible();
    expect(within(secondCourse).queryByText(courses[1].shortDescription)).not.toBeInTheDocument();

    await userEvent.click(secondCourseTrigger);
    expect(firstCourseTrigger).toHaveAttribute('aria-expanded', 'true');
    expect(secondCourseTrigger).toHaveAttribute('aria-expanded', 'true');
    expect(within(firstCourse).getByText(courses[0].shortDescription)).toBeVisible();
    expect(within(secondCourse).getByText(courses[1].shortDescription)).toBeVisible();

    await userEvent.click(firstCourseTrigger);
    expect(firstCourseTrigger).toHaveAttribute('aria-expanded', 'false');
    expect(secondCourseTrigger).toHaveAttribute('aria-expanded', 'true');
  });

  describe('navigation scrollspy', () => {
    beforeEach(() => {
      mockNavHeight('56px');
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('picks the active section nearest the boundary with deterministic tie-breaking', async () => {
      await renderPathwayDetailPage();
      const about = document.getElementById('about') as HTMLElement;
      const credentials = document.getElementById('credentials') as HTMLElement;

      setSectionTop(credentials, 56);
      setSectionTop(about, 250);
      fireIntersections(makeEntry(credentials, true), makeEntry(about, true));
      expectCurrentSection('credentials');

      setSectionTop(credentials, -100);
      setSectionTop(about, 56);
      fireIntersections(makeEntry(credentials, false), makeEntry(about, true));
      expectCurrentSection('about');

      setSectionTop(about, 56);
      setSectionTop(credentials, 56);
      fireIntersections(makeEntry(about, true), makeEntry(credentials, true));
      expectCurrentSection('about');

      setSectionTop(about, -100);
      setSectionTop(credentials, 56);
      fireIntersections(makeEntry(about, false), makeEntry(credentials, true));
      expectCurrentSection('credentials');

      setSectionTop(about, -10);
      setSectionTop(credentials, -20);
      fireIntersections(makeEntry(about, false), makeEntry(credentials, false));
      expectCurrentSection('credentials');
    });

    it('skips a tracked section removed from the DOM before the observer callback', async () => {
      await renderPathwayDetailPage();
      const about = document.getElementById('about') as HTMLElement;
      const credentials = document.getElementById('credentials') as HTMLElement;
      setSectionTop(about, 56);
      fireIntersections(makeEntry(about, true));
      expectCurrentSection('about');

      about.remove();
      setSectionTop(credentials, 56);

      expect(() => fireIntersections(makeEntry(credentials, true))).not.toThrow();
      expectCurrentSection('credentials');
    });

    it('re-reads section geometry fresh instead of trusting cached entry geometry', async () => {
      await renderPathwayDetailPage();
      const about = document.getElementById('about') as HTMLElement;
      const credentials = document.getElementById('credentials') as HTMLElement;
      setSectionTop(credentials, 56);
      setSectionTop(about, 250);
      fireIntersections(makeEntry(credentials, true), makeEntry(about, true));
      expectCurrentSection('credentials');

      // Only fresh DOM geometry shows About crossed the boundary.
      setSectionTop(credentials, 250);
      setSectionTop(about, 56);
      fireIntersections(makeEntry(about, true));
      expectCurrentSection('about');
    });

    it('synchronizes the hash only when it does not already match the active section', async () => {
      window.history.replaceState(null, '', '/catalog/pathways/pathway-1?tab=courses');
      const { unmount } = await renderPathwayDetailPage();
      const credentials = document.getElementById('credentials') as HTMLElement;
      setSectionTop(credentials, 56);
      fireIntersections(makeEntry(credentials, true));
      expect(window.location.href).toBe('http://localhost/catalog/pathways/pathway-1?tab=courses#credentials');

      unmount();
      window.history.replaceState(null, '', '/catalog/pathways/pathway-1#credentials');
      await renderPathwayDetailPage();
      const reloadedCredentials = document.getElementById('credentials') as HTMLElement;
      setSectionTop(reloadedCredentials, 56);
      fireIntersections(makeEntry(reloadedCredentials, true));
      expect(window.location.href).toBe('http://localhost/catalog/pathways/pathway-1#credentials');
    });

    it('falls back to a zero rootMargin without the nav-height custom property', async () => {
      await renderPathwayDetailPage();
      expect(getObserver().options.rootMargin).toBe('-56px 0px 0px 0px');

      jest.restoreAllMocks();
      await renderPathwayDetailPage();
      expect(getObserver().options.rootMargin).toBe('-0px 0px 0px 0px');
    });

    it('writes the measured panel height to the page and rebuilds the observer', async () => {
      await renderPathwayDetailPage();

      const page = document.querySelector('.pathway-detail-page') as HTMLElement;
      const nav = document.querySelector('.pathway-detail-nav') as HTMLElement;

      expect(getObserver().options.rootMargin).toBe('-56px 0px 0px 0px');
      expect(page.style.getPropertyValue('--pathway-detail-nav-height')).toBe('');

      jest.spyOn(nav, 'getBoundingClientRect').mockReturnValue({ height: 148 } as DOMRect);
      act(() => {
        window.dispatchEvent(new Event('resize'));
      });

      expect(page.style.getPropertyValue('--pathway-detail-nav-height')).toBe('148px');
      expect(getObserver().options.rootMargin).toBe('-148px 0px 0px 0px');
      expect(MockIntersectionObserver.instances).toHaveLength(2);
      expect(MockIntersectionObserver.instances[0].disconnect).toHaveBeenCalled();

      act(() => {
        window.dispatchEvent(new Event('resize'));
      });
      expect(MockIntersectionObserver.instances).toHaveLength(2);
    });

    it('observes each of the two sections once and disconnects on unmount', async () => {
      const { unmount } = await renderPathwayDetailPage();
      const observer = getObserver();

      expect(observer.observe).toHaveBeenCalledTimes(2);
      expect(observer.observe.mock.calls.map(([section]) => (section as HTMLElement).id)).toEqual([
        'about',
        'credentials',
      ]);

      unmount();
      expect(observer.disconnect).toHaveBeenCalledTimes(1);
    });

    it('does nothing when the page layout is absent', () => {
      const { result, unmount } = renderHook(() => usePathwayNavigation());

      expect(MockIntersectionObserver.instances).toHaveLength(0);
      expect(result.current.isNavSticky).toBe(false);

      unmount();
    });

    describe('deep-link alignment', () => {
      let scrollIntoView: jest.Mock;
      let restoreScrollIntoView: () => void;

      beforeEach(() => {
        ({ scrollIntoView, restore: restoreScrollIntoView } = installScrollIntoViewMock());
      });

      afterEach(() => {
        restoreScrollIntoView();
      });

      it.each([
        {
          label: 'pinned',
          navRect: { top: 0, bottom: 143, height: 143 },
          aboutTop: -200,
          credentialsTop: 143,
          firstEntries: ['credentials'] as const,
          scrollBeforeFirstDelivery: true,
          aboutTopAfterScroll: 143,
        },
        {
          label: 'clamped',
          navRect: null,
          aboutTop: 0,
          credentialsTop: 500,
          firstEntries: ['about', 'credentials'] as const,
          scrollBeforeFirstDelivery: false,
          aboutTopAfterScroll: 56,
        },
      ])(
        'keeps a cold #credentials deep link through the first observer when $label, then follows a scroll to About',
        async ({
          navRect,
          aboutTop,
          credentialsTop,
          firstEntries,
          scrollBeforeFirstDelivery,
          aboutTopAfterScroll,
        }) => {
          window.history.replaceState(null, '', '/catalog/pathways/pathway-1#credentials');
          await renderPathwayDetailPage();

          const about = document.getElementById('about') as HTMLElement;
          const credentials = document.getElementById('credentials') as HTMLElement;
          expect(scrollIntoView.mock.instances[0]).toBe(credentials);

          const nav = document.querySelector('.pathway-detail-nav') as HTMLElement;
          if (navRect) {
            jest.spyOn(nav, 'getBoundingClientRect').mockReturnValue(navRect as DOMRect);
          }
          setSectionTop(about, aboutTop);
          setSectionTop(credentials, credentialsTop);
          if (scrollBeforeFirstDelivery) {
            act(() => {
              window.dispatchEvent(new Event('scroll'));
            });
          }
          fireIntersections(
            ...firstEntries.map((id) => makeEntry(id === 'about' ? about : credentials, true)),
          );
          expect(window.location.hash).toBe('#credentials');
          expectCurrentSection('credentials');

          setSectionTop(about, aboutTopAfterScroll);
          setSectionTop(credentials, -100);
          act(() => {
            window.dispatchEvent(new Event('scroll'));
          });
          fireIntersections(makeEntry(about, true), makeEntry(credentials, false));
          expect(window.location.hash).toBe('#about');
          expectCurrentSection('about');
        },
      );

      it('keeps a cold #credentials deep link when a rebuild precedes the first delivery', async () => {
        window.history.replaceState(null, '', '/catalog/pathways/pathway-1#credentials');
        await renderPathwayDetailPage();
        const nav = document.querySelector('.pathway-detail-nav') as HTMLElement;
        const about = document.getElementById('about') as HTMLElement;
        const credentials = document.getElementById('credentials') as HTMLElement;

        expect(scrollIntoView.mock.instances).toEqual([credentials]);

        // The summary grows the pinned bar before the observer delivers an entry.
        jest.spyOn(nav, 'getBoundingClientRect').mockReturnValue({ top: -1, bottom: 148, height: 148 } as DOMRect);
        act(() => {
          window.dispatchEvent(new Event('scroll'));
        });
        expect(MockIntersectionObserver.instances).toHaveLength(2);
        expect(MockIntersectionObserver.instances[0].disconnect).toHaveBeenCalled();

        setSectionTop(about, 148);
        setSectionTop(credentials, 1200);
        fireIntersections(makeEntry(about, true), makeEntry(credentials, true));
        expect(window.location.hash).toBe('#credentials');
        expectCurrentSection('credentials');

        fireIntersections(makeEntry(about, true), makeEntry(credentials, false));
        expect(window.location.hash).toBe('#about');
        expectCurrentSection('about');
      });

      it('ignores a missing deep-link target when only some sections are rendered', () => {
        window.history.replaceState(null, '', '/catalog/pathways/pathway-1#credentials');
        const fixture = rtlRender(
          <div className="pathway-detail-page">
            <div className="pathway-detail-nav" />
            <section id="about" />
          </div>,
        );

        try {
          const hook = renderHook(() => usePathwayNavigation());

          try {
            expect(scrollIntoView).not.toHaveBeenCalled();
            const observer = getObserver();
            expect(observer.observe).toHaveBeenCalledTimes(1);
            expect((observer.observe.mock.calls[0][0] as HTMLElement).id).toBe('about');
          } finally {
            hook.unmount();
          }
        } finally {
          fixture.unmount();
        }
      });

      it('re-aligns a cold deep link after the pinned summary grows the nav', async () => {
        const originalGetBoundingClientRect = Element.prototype.getBoundingClientRect;
        jest.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
          if (!this.classList?.contains('pathway-detail-nav')) {
            return originalGetBoundingClientRect.call(this);
          }
          const summaryMounted = document.querySelector('.pathway-detail-nav-summary') !== null;
          return summaryMounted
            ? ({ top: -1, bottom: 148, height: 148 } as DOMRect)
            : ({ top: 0, bottom: 56, height: 56 } as DOMRect);
        });

        window.history.replaceState(null, '', '/catalog/pathways/pathway-1#credentials');
        await renderPathwayDetailPage();

        // The summary grows the nav after load; wait for the second alignment at 148px.
        const credentials = document.getElementById('credentials') as HTMLElement;
        await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(2));

        const page = document.querySelector('.pathway-detail-page') as HTMLElement;
        expect(document.querySelector('.pathway-detail-nav-summary')).toBeInTheDocument();
        expect(page.style.getPropertyValue('--pathway-detail-nav-height')).toBe('148px');
        expect(scrollIntoView.mock.instances).toEqual([credentials, credentials]);
        scrollIntoView.mock.calls.forEach(([options]) => {
          expect(options).toEqual({ block: 'start', behavior: 'instant' });
        });

        act(() => {
          window.dispatchEvent(new Event('resize'));
        });
        expect(scrollIntoView).toHaveBeenCalledTimes(2);
      });
    });
  });

  it('renders pathway share copy for the current URL as the address changes', async () => {
    window.history.replaceState(null, '', '/catalog/pathways/pathway-1');
    await renderPathwayDetailPage();

    expectShareUrlsOnCurrentAddress();

    // Re-selecting the active About section must still name the synchronized address.
    const about = document.getElementById('about') as HTMLElement;
    setSectionTop(about, 56);
    fireIntersections(makeEntry(about, true));
    expect(window.location.hash).toBe('#about');
    expectShareUrlsOnCurrentAddress();

    const credentials = document.getElementById('credentials') as HTMLElement;
    setSectionTop(about, 250);
    setSectionTop(credentials, 56);
    fireIntersections(makeEntry(credentials, true));
    expect(window.location.hash).toBe('#credentials');
    expectShareUrlsOnCurrentAddress();
  });

  it('synchronizes the address before rendering when a tab is clicked', async () => {
    await renderPathwayDetailPage();
    const aboutLink = screen.getByRole('link', { name: messages.aboutNavLink.defaultMessage });
    const credentialsLink = screen.getByRole('link', { name: messages.credentialsNavLink.defaultMessage });

    await userEvent.click(aboutLink);
    expect(window.location.hash).toBe('#about');
    expectShareUrlsOnCurrentAddress();

    await userEvent.click(credentialsLink);
    expect(window.location.hash).toBe('#credentials');
    expectShareUrlsOnCurrentAddress();
  });

  it('shows the loading state while the record is in flight', async () => {
    renderPathwayDetailPageWithoutWaiting();

    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();

    await screen.findByRole('heading', { level: 1, name: mockPathwayDetailData.name });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('shows the danger alert when the fetch fails with nothing cached', async () => {
    mockFetchPathwayDetail.mockRejectedValueOnce(new Error('offline'));
    renderPathwayDetailPageWithoutWaiting();

    const alert = await screen.findByTestId('pathway-error');
    expect(alert).toHaveTextContent(
      messages.errorMessage.defaultMessage.replace('{supportEmail}', getStringConfig('INFO_EMAIL')),
    );
    expect(alert).not.toHaveTextContent(messages.notFound.defaultMessage);
    expect(screen.queryByTestId('not-found-page')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
  });

  it('renders the not-found page when the response carries no record', async () => {
    mockFetchPathwayDetail.mockResolvedValueOnce(null);
    renderPathwayDetailPageWithoutWaiting();

    expect(await screen.findByTestId('not-found-page')).toHaveTextContent(messages.notFound.defaultMessage);
    expect(screen.queryByTestId('pathway-error')).not.toBeInTheDocument();
  });

  it('keeps the loaded pathway when a background refetch fails', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await renderPathwayDetailPage(queryClient);

    expect(screen.getByRole('heading', { level: 1, name: mockPathwayDetailData.name })).toBeInTheDocument();

    mockFetchPathwayDetail.mockRejectedValueOnce(new Error('offline'));
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: ['pathwayDetail', mockPathwayDetailData.id] });
    });

    expect(mockFetchPathwayDetail).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('heading', { level: 1, name: mockPathwayDetailData.name })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: messages.aboutHeading.defaultMessage })).toBeInTheDocument();
    expect(screen.queryByTestId('pathway-error')).not.toBeInTheDocument();
    expect(screen.queryByTestId('not-found-page')).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('resets each expanded list when a cached pathway switch replaces the record', async () => {
    const recordA = { ...pathwayFor('pathway-a'), name: 'Pathway A' };
    const recordB = { ...pathwayFor('pathway-b'), name: 'Pathway B' };
    // Both ids are seeded so B renders from cache without a pending unmount resetting the lists.
    mockFetchPathwayDetail.mockImplementation((pathwayId: string) => Promise.resolve(
      pathwayId === recordB.id ? recordB : recordA,
    ));
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    queryClient.setQueryData(['pathwayDetail', recordA.id], recordA);
    queryClient.setQueryData(['pathwayDetail', recordB.id], recordB);

    renderCachedPathwaySwitch(queryClient, recordA.id, recordB.id);

    expect(await screen.findByRole('heading', { level: 1, name: recordA.name })).toBeInTheDocument();

    const { courses, credentials } = mockPathwayDetailData;
    const aboutA = getSection(messages.aboutHeading.defaultMessage);
    const credentialsA = getSection(messages.credentialsHeading.defaultMessage);

    await userEvent.click(within(aboutA).getByRole('button', { name: messages.seeMoreBtn.defaultMessage }));
    await userEvent.click(within(credentialsA).getByRole('button', { name: messages.seeMoreBtn.defaultMessage }));

    const lastCourse = courses[7].title;
    const lastCredential = credentialCourseTitle(credentials[7].courseTitle);
    expect(within(aboutA).getByText(lastCourse)).toBeInTheDocument();
    expect(within(credentialsA).getByText(lastCredential)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: SWITCH_LABEL }));

    expect(await screen.findByRole('heading', { level: 1, name: recordB.name })).toBeInTheDocument();
    expect(queryClient.getQueryState(['pathwayDetail', recordB.id])?.status).toBe('success');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    const aboutB = getSection(messages.aboutHeading.defaultMessage);
    const credentialsB = getSection(messages.credentialsHeading.defaultMessage);
    const lastVisibleCourse = courses[INITIAL_VISIBLE_COUNT - 1].title;
    const firstHiddenCourse = courses[INITIAL_VISIBLE_COUNT].title;
    const lastVisibleCredential = credentialCourseTitle(credentials[INITIAL_VISIBLE_COUNT - 1].courseTitle);
    const firstHiddenCredential = credentialCourseTitle(credentials[INITIAL_VISIBLE_COUNT].courseTitle);

    expect(within(aboutB).queryByText(lastCourse)).not.toBeInTheDocument();
    expect(within(credentialsB).queryByText(lastCredential)).not.toBeInTheDocument();
    expect(within(aboutB).getByText(lastVisibleCourse)).toBeInTheDocument();
    expect(within(aboutB).queryByText(firstHiddenCourse)).not.toBeInTheDocument();
    expect(within(credentialsB).getByText(lastVisibleCredential)).toBeInTheDocument();
    expect(within(credentialsB).queryByText(firstHiddenCredential)).not.toBeInTheDocument();

    expect(within(aboutB).getByRole('button', { name: messages.seeMoreBtn.defaultMessage })).toBeInTheDocument();
    expect(within(credentialsB).getByRole('button', { name: messages.seeMoreBtn.defaultMessage })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: messages.seeLessBtn.defaultMessage })).not.toBeInTheDocument();
  });

  it('renders repeated about paragraphs', async () => {
    const paragraph = 'This paragraph appears twice on purpose.';
    mockFetchPathwayDetail.mockResolvedValueOnce({
      ...pathwayFor('repeated-paragraphs'),
      about: [paragraph, paragraph],
    });

    await renderPathwayDetailPage();

    expect(screen.getAllByText(paragraph)).toHaveLength(2);
  });
});
