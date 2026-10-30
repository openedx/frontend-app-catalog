import { useState } from 'react';
import {
  MemoryRouter, Route, Routes, useNavigate,
} from 'react-router-dom';
import {
  act, fireEvent, render as rtlRender, renderHook, screen, waitFor, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import {
  EnvironmentTypes, getAppConfig, getSiteConfig, IntlProvider, resolveRouteByRole, setSiteConfig,
} from '@openedx/frontend-base';
import { mockCourseAboutResponse, mockPathwayDetailData } from '@src/__mocks__';
import placeholderImage from '@src/assets/images/placeholder-image.svg';
import { getStringConfig } from '@src/config';
import { appId, courseAboutRole } from '@src/constants';
import { fetchCourseAboutData } from '@src/course-about/data/api';
import sidebarDetailsMessages from '@src/course-about/course-sidebar/sidebar-details/messages';
import sidebarSocialMessages from '@src/course-about/course-sidebar/sidebar-social/messages';
import courseAboutMessages from '@src/course-about/messages';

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

// The embedded course About body renders CourseOverview, which reads the
// authenticated user to decide whether to show the Studio edit action.
jest.mock('@openedx/frontend-base', () => ({
  ...jest.requireActual('@openedx/frontend-base'),
  getAuthenticatedUser: jest.fn(() => null),
  resolveRouteByRole: jest.fn(),
}));

// The course modal fetches the full Course About record for the course it opens.
jest.mock('@src/course-about/data/api', () => ({
  ...jest.requireActual('@src/course-about/data/api'),
  fetchCourseAboutData: jest.fn(),
}));

jest.mock('./data/api', () => ({
  ...jest.requireActual('./data/api'),
  fetchPathwayDetail: jest.fn(),
}));

const mockResolveRouteByRole = resolveRouteByRole as jest.Mock;
const mockFetchCourseAboutData = fetchCourseAboutData as jest.Mock;
const mockFetchPathwayDetail = fetchPathwayDetail as jest.Mock;

/**
 * Real LMS course key. The pathway fixture's IDs are static slugs the modal
 * renders as a bundled fixture, so one course carries a real key to keep the
 * modal's fetch path exercised.
 */
const REAL_COURSE_ID = 'course-v1:opencraft+DE101+2027';

/**
 * The shared sample record with the per-test variants applied: a real LMS key
 * on the second course, enrollment, the optional certificate label, and the
 * optional start date. The id always comes from the requested route id.
 */
const pathwayFor = (pathwayId: string) => {
  const { certificateLabel, start, ...rest } = mockPathwayDetailData;
  const label = mockCertificateLabel === undefined ? certificateLabel : mockCertificateLabel;
  const startValue = mockStart === undefined ? start : mockStart;
  return {
    ...rest,
    id: pathwayId,
    courses: rest.courses.map((course, index) => (
      index === 1 ? { ...course, id: REAL_COURSE_ID } : course
    )),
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

const fireWindowEvent = (type: 'scroll' | 'resize') => {
  act(() => {
    window.dispatchEvent(new Event(type));
  });
};

const installPageMetrics = (scrollY: number, innerHeight: number, scrollHeight: number) => {
  const originals = [
    [window, 'innerHeight', Object.getOwnPropertyDescriptor(window, 'innerHeight')],
    [window, 'scrollY', Object.getOwnPropertyDescriptor(window, 'scrollY')],
    [
      document.documentElement,
      'scrollHeight',
      Object.getOwnPropertyDescriptor(document.documentElement, 'scrollHeight'),
    ],
  ] as const;
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: innerHeight });
  Object.defineProperty(window, 'scrollY', { configurable: true, value: scrollY });
  Object.defineProperty(document.documentElement, 'scrollHeight', {
    configurable: true,
    value: scrollHeight,
  });
  return () => {
    originals.forEach(([target, property, descriptor]) => {
      if (descriptor) {
        Object.defineProperty(target, property, descriptor);
      } else {
        Reflect.deleteProperty(target, property);
      }
    });
  };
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
    mockResolveRouteByRole.mockReset().mockReturnValue(null);
    mockFetchCourseAboutData.mockReset().mockResolvedValue(mockCourseAboutResponse);
    window.history.replaceState(null, '', `/catalog/pathways/${mockPathwayDetailData.id}`);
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

  it('marks the initial navigation item from the URL', async () => {
    const { unmount } = await renderPathwayDetailPage();

    expect(sectionLink('about')).toHaveClass('active');
    expectCurrentSection('about');

    unmount();

    window.history.replaceState(null, '', '/catalog/pathways/pathway-1#credentials');
    await renderPathwayDetailPage();

    expect(sectionLink('credentials')).toHaveClass('active');
    expectCurrentSection('credentials');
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
    expect(within(firstCourse).getByRole('button', { name: messages.learnMoreBtn.defaultMessage })).toBeEnabled();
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

  describe('course modal', () => {
    // The offline case flips React Query's online manager; always restore it.
    afterEach(() => {
      onlineManager.setOnline(true);
    });

    const getDialog = (courseTitle: string) => (
      screen.findByRole('dialog', { name: `Learn more about ${courseTitle}` })
    );

    /** Opens the dialog from its course row without waiting for the fetch to settle. */
    const openFromRow = async (courseIndex: number) => {
      const course = mockPathwayDetailData.courses[courseIndex];
      const aboutSection = getSection(messages.aboutHeading.defaultMessage);
      const trigger = within(aboutSection).getByRole('button', {
        name: (name) => name.includes(course.title),
      });
      await userEvent.click(trigger);
      const collapsible = trigger.closest('.collapsible-card') as HTMLElement;
      await userEvent.click(
        within(collapsible).getByRole('button', { name: messages.learnMoreBtn.defaultMessage }),
      );
      return { course, dialog: await getDialog(course.title) };
    };

    /** Opens the dialog without waiting for its Course About fetch to settle. */
    const openDialog = async (courseIndex = 0) => {
      await renderPathwayDetailPage();
      return openFromRow(courseIndex);
    };

    const openModal = async (courseIndex = 0) => {
      const { dialog } = await openDialog(courseIndex);
      return dialog;
    };

    /** Re-opens the dialog from the already expanded course row. */
    const openAgain = async (course: PathwayCourse) => {
      const aboutSection = getSection(messages.aboutHeading.defaultMessage);
      const collapsible = within(aboutSection)
        .getByRole('button', { name: (name) => name.includes(course.title) })
        .closest('.collapsible-card') as HTMLElement;
      await userEvent.click(
        within(collapsible).getByRole('button', { name: messages.learnMoreBtn.defaultMessage }),
      );
      return getDialog(course.title);
    };

    it('keeps the cached Course About content when a refetch fails', async () => {
      const course = mockPathwayDetailData.courses[1];
      const dialog = await openModal(1);
      expect(within(dialog).getByRole('heading', { level: 1, name: mockCourseAboutResponse.name }))
        .toBeInTheDocument();

      await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
      expect(screen.queryByRole('dialog', { name: `Learn more about ${course.title}` }))
        .not.toBeInTheDocument();

      // Reopening refetches; a failed refetch must not hide the cached record.
      mockFetchCourseAboutData.mockRejectedValueOnce(new Error('refetch failed'));
      const reopened = await openAgain(course);
      await waitFor(() => expect(mockFetchCourseAboutData).toHaveBeenCalledTimes(2));
      // Let the failed refetch settle before asserting the body survived it.
      await act(async () => {
        await new Promise((resolve) => {
          setTimeout(resolve, 0);
        });
      });

      expect(within(reopened).getByRole('heading', { level: 1, name: mockCourseAboutResponse.name }))
        .toBeInTheDocument();
      expect(within(reopened).queryByRole('alert')).not.toBeInTheDocument();
    });

    it('requests nothing while the dialog is closed', async () => {
      await renderPathwayDetailPage();

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(mockFetchCourseAboutData).not.toHaveBeenCalled();
    });

    it('fetches the opened course by its course ID and renders the fetched record', async () => {
      const course = mockPathwayDetailData.courses[1];
      const dialog = await openModal(1);

      expect(mockFetchCourseAboutData).toHaveBeenCalledTimes(1);
      // A real LMS course key, not a fixture course ID: only fixture IDs skip the fetch.
      expect(mockFetchCourseAboutData).toHaveBeenCalledWith(REAL_COURSE_ID);

      // The dialog chrome names the course from the pathway summary; the body
      // renders the fetched record, not the pathway fixture.
      expect(dialog).toHaveAccessibleName(`Learn more about ${course.title}`);
      expect(within(dialog).getByRole('heading', { level: 1, name: mockCourseAboutResponse.name }))
        .toBeInTheDocument();
      expect(within(dialog).getByText(mockCourseAboutResponse.shortDescription)).toBeInTheDocument();
      expect(within(dialog).getByText('Course overview content')).toBeInTheDocument();
      expect(within(dialog).getByText(sidebarDetailsMessages.courseNumber.defaultMessage)).toBeInTheDocument();
    });

    it('renders the bundled Course About fixture for a pathway fixture course ID in production without fetching', async () => {
      const realSiteConfig = getSiteConfig();
      // Production, not development: the fixture course IDs are static slugs in
      // every environment, so the fixture must not depend on the environment mode.
      setSiteConfig({ ...realSiteConfig, environment: EnvironmentTypes.PRODUCTION });

      try {
        const { dialog } = await openDialog();

        // A known fixture course ID renders the fixture directly, so the shared fetch never runs.
        expect(mockFetchCourseAboutData).not.toHaveBeenCalled();
        expect(within(dialog).getByRole('heading', { level: 1, name: mockCourseAboutResponse.name }))
          .toBeInTheDocument();
        expect(within(dialog).getByText(mockCourseAboutResponse.shortDescription)).toBeInTheDocument();
        expect(within(dialog).getByText('Course overview content')).toBeInTheDocument();
      } finally {
        setSiteConfig(realSiteConfig);
      }
    });

    it('shows an accessible loading state in the dialog while the request is pending', async () => {
      mockFetchCourseAboutData.mockReturnValue(new Promise(() => {}));
      const { dialog } = await openDialog(1);

      expect(within(dialog).getByRole('status')).toBeInTheDocument();
      // The dialog chrome keeps naming the course from the pathway summary.
      expect(dialog).toHaveAccessibleName(
        `Learn more about ${mockPathwayDetailData.courses[1].title}`,
      );
      expect(within(dialog).queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
    });

    it('shows an accessible error alert with support copy and no course content when the request fails', async () => {
      mockFetchCourseAboutData.mockRejectedValue(new Error('boom'));
      const { dialog } = await openDialog(1);
      const supportEmail = getAppConfig(appId).INFO_EMAIL as string;
      const expectedMessage = courseAboutMessages.errorMessage.defaultMessage
        .replace('{supportEmail}', supportEmail);

      expect(expectedMessage).not.toBe('');
      expect(await within(dialog).findByRole('alert')).toHaveTextContent(expectedMessage);
      expect(within(dialog).getByText(expectedMessage)).toBeVisible();
      expect(within(dialog).queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
      expect(within(dialog).queryByRole('status')).not.toBeInTheDocument();
    });

    it('shows a loading state instead of a blank body while the query cannot start', async () => {
      // Load the page while online: only the dialog's own query must stay paused.
      await renderPathwayDetailPage();
      // Offline: React Query pauses the query, so it is pending but not fetching.
      onlineManager.setOnline(false);
      const { dialog } = await openFromRow(1);

      expect(within(dialog).getByRole('status')).toBeInTheDocument();
      expect(mockFetchCourseAboutData).not.toHaveBeenCalled();
    });

    it('shows the pathway context banner with the pathway name bold', async () => {
      const dialog = await openModal();
      const { name: pathwayName } = mockPathwayDetailData;

      // The banner title renders as a non-heading element (compact bar).
      const banner = within(dialog).getByText(
        (_, element) => element?.tagName === 'P'
          && element.textContent === `This course is a part of the ${pathwayName} pathway.`,
      );
      const boldPathwayName = within(banner).getByText(pathwayName);
      expect(boldPathwayName.tagName).toBe('STRONG');
    });

    it('renders no enrollment or view-course actions inside the dialog', async () => {
      const dialog = await openModal();

      expect(within(dialog).queryByRole('button', { name: /enroll/i })).not.toBeInTheDocument();
      expect(within(dialog).queryByRole('button', { name: /view course/i })).not.toBeInTheDocument();
      // hideActions removes the intro action footer entirely.
      expect(dialog.querySelector('.card-footer')).not.toBeInTheDocument();
    });

    it('closes via the close button and Escape without changing the URL', async () => {
      const course = mockPathwayDetailData.courses[0];
      const dialog = await openModal();
      const { pathname, hash, search } = window.location;

      await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
      expect(screen.queryByRole('dialog', { name: `Learn more about ${course.title}` })).not.toBeInTheDocument();
      expect(window.location.pathname).toBe(pathname);
      expect(window.location.hash).toBe(hash);
      expect(window.location.search).toBe(search);

      // Reopening still works after a close, and Escape closes again.
      const aboutSection = getSection(messages.aboutHeading.defaultMessage);
      const collapsible = within(aboutSection)
        .getByRole('button', { name: (name) => name.includes(course.title) })
        .closest('.collapsible-card') as HTMLElement;
      await userEvent.click(within(collapsible).getByRole('button', { name: messages.learnMoreBtn.defaultMessage }));
      const reopened = await getDialog(course.title);
      expect(reopened).toBeInTheDocument();
      await userEvent.keyboard('{Escape}');
      expect(screen.queryByRole('dialog', { name: `Learn more about ${course.title}` })).not.toBeInTheDocument();
      expect(window.location.pathname).toBe(pathname);
      expect(window.location.hash).toBe(hash);
      expect(window.location.search).toBe(search);
    });

    it('shares the selected course About URL, not the pathway URL, from the modal', async () => {
      const course = mockPathwayDetailData.courses[0];
      const courseAboutPath = `/catalog/courses/${course.id}/about`;
      const expectedCourseUrl = new URL(courseAboutPath, getSiteConfig().baseUrl).href;
      mockResolveRouteByRole.mockReturnValue({ url: courseAboutPath, isInternal: true });
      // A hash on the pathway URL must never leak into the modal share target.
      window.history.replaceState(null, '', '/catalog/pathways/pathway-1#credentials');

      const dialog = await openModal();

      // The social Adapter's region renders while a target is resolvable; the
      // unresolvable case is asserted by its own test below.
      expect(within(dialog).getByLabelText(
        sidebarSocialMessages.socialSharingOptionsAriaLabel.defaultMessage,
      )).toBeInTheDocument();

      expect(mockResolveRouteByRole).toHaveBeenCalledWith(courseAboutRole, {
        courseId: course.id,
      });

      const getShareUrl = (label: string) => {
        const link = within(dialog).getByText(label).closest('a');
        expect(link).not.toBeNull();
        return new URL((link as HTMLAnchorElement).href);
      };

      const facebookUrl = getShareUrl(sidebarSocialMessages.socialSharingFacebook.defaultMessage);
      expect(facebookUrl.origin).toBe('https://www.facebook.com');
      expect(facebookUrl.pathname).toBe('/sharer/sharer.php');
      const facebookTarget = facebookUrl.searchParams.get('u') ?? '';
      expect(facebookTarget).toBe(expectedCourseUrl);
      expect(facebookTarget).not.toContain('/pathways/');

      const tweetText = getShareUrl(sidebarSocialMessages.socialSharingTwitter.defaultMessage)
        .searchParams.get('text') ?? '';
      expect(tweetText).toContain(mockCourseAboutResponse.displayNumberWithDefault);
      expect(tweetText).toContain(mockCourseAboutResponse.name);
      expect(tweetText).toContain(expectedCourseUrl);
      expect(tweetText).not.toContain('/pathways/');
      expect(tweetText).not.toContain('#credentials');

      const emailUrl = getShareUrl(sidebarSocialMessages.socialSharingEmail.defaultMessage);
      expect(emailUrl.protocol).toBe('mailto:');
      const emailBody = emailUrl.searchParams.get('body') ?? '';
      expect(emailBody).toContain(mockCourseAboutResponse.displayNumberWithDefault);
      expect(emailBody).toContain(mockCourseAboutResponse.name);
      expect(emailBody).toContain(expectedCourseUrl);
      expect(emailBody).not.toContain('/pathways/');
      expect(emailBody).not.toContain('#credentials');
    });

    it('omits the modal social controls when the course About route cannot be resolved', async () => {
      mockResolveRouteByRole.mockReturnValue(null);

      const dialog = await openModal();

      expect(within(dialog).queryByText(sidebarSocialMessages.socialSharingTwitter.defaultMessage))
        .not.toBeInTheDocument();
      expect(within(dialog).queryByText(sidebarSocialMessages.socialSharingFacebook.defaultMessage))
        .not.toBeInTheDocument();
      expect(within(dialog).queryByText(sidebarSocialMessages.socialSharingEmail.defaultMessage))
        .not.toBeInTheDocument();
      // The social Adapter's region itself is absent, not merely rendered empty.
      expect(within(dialog).queryByLabelText(
        sidebarSocialMessages.socialSharingOptionsAriaLabel.defaultMessage,
      )).not.toBeInTheDocument();
      // The rest of the course content still renders, and pathway-level sharing is untouched.
      expect(within(dialog).getByRole('heading', { level: 1, name: mockCourseAboutResponse.name }))
        .toBeInTheDocument();
      expect(screen.getByText(messages.shareFacebookLabel.defaultMessage)).toBeInTheDocument();
    });
  });

  describe('navigation', () => {
    beforeEach(() => {
      mockNavHeight('56px');
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('updates the address on tab click and keeps a single active tab when scrolling off it', async () => {
      await renderPathwayDetailPage();
      const aboutLink = sectionLink('about');
      const credentialsLink = sectionLink('credentials');
      const about = document.getElementById('about') as HTMLElement;
      const credentials = document.getElementById('credentials') as HTMLElement;

      await userEvent.click(aboutLink);
      expect(window.location.hash).toBe('#about');
      expectShareUrlsOnCurrentAddress();

      await userEvent.click(credentialsLink);
      expect(window.location.hash).toBe('#credentials');
      expectShareUrlsOnCurrentAddress();
      expectCurrentSection('credentials');

      setSectionTop(about, 56);
      setSectionTop(credentials, 800);
      fireWindowEvent('scroll');

      expectCurrentSection('about');
      expect(aboutLink).toHaveClass('active');
      expect(credentialsLink).not.toHaveClass('active');
      const sectionNav = screen.getByRole('navigation', { name: messages.sectionsNavLabel.defaultMessage });
      expect(within(sectionNav).getAllByRole('link', { current: 'location' })).toHaveLength(1);
    });

    it('tracks scroll position within subpixel tolerance without adding history entries', async () => {
      window.history.replaceState(null, '', '/catalog/pathways/pathway-1?tab=courses');
      const { unmount } = await renderPathwayDetailPage();
      const about = document.getElementById('about') as HTMLElement;
      const credentials = document.getElementById('credentials') as HTMLElement;
      const replaceState = jest.spyOn(window.history, 'replaceState');
      const historyLength = window.history.length;

      setSectionTop(about, 56);
      setSectionTop(credentials, 800);
      fireWindowEvent('scroll');
      expectCurrentSection('about');
      expect(window.location.href).toBe('http://localhost/catalog/pathways/pathway-1?tab=courses#about');
      expect(replaceState).toHaveBeenCalledTimes(1);
      expectShareUrlsOnCurrentAddress();

      // 0.3px below the 56px nav still counts; just beyond the 1px tolerance stays About.
      setSectionTop(credentials, 57.3);
      fireWindowEvent('scroll');
      expectCurrentSection('about');
      expect(replaceState).toHaveBeenCalledTimes(1);

      setSectionTop(about, -100);
      setSectionTop(credentials, 56.3);
      fireWindowEvent('scroll');
      expectCurrentSection('credentials');
      expect(window.location.href).toBe('http://localhost/catalog/pathways/pathway-1?tab=courses#credentials');
      expect(replaceState).toHaveBeenCalledTimes(2);
      expectShareUrlsOnCurrentAddress();

      fireWindowEvent('scroll');
      expect(replaceState).toHaveBeenCalledTimes(2);
      expect(window.history.length).toBe(historyLength);

      unmount();
      window.history.replaceState(null, '', '/catalog/pathways/pathway-1?tab=courses#credentials');
      await renderPathwayDetailPage();
      const deepLinkedAbout = document.getElementById('about') as HTMLElement;
      const deepLinkedCredentials = document.getElementById('credentials') as HTMLElement;
      setSectionTop(deepLinkedAbout, -100);
      setSectionTop(deepLinkedCredentials, 56);
      replaceState.mockClear();
      fireWindowEvent('scroll');
      expect(window.location.href).toBe('http://localhost/catalog/pathways/pathway-1?tab=courses#credentials');
      expect(replaceState).not.toHaveBeenCalled();
    });

    it('uses the stylesheet nav height as fallback and writes measured height on resize', async () => {
      await renderPathwayDetailPage();
      const page = document.querySelector('.pathway-detail-page') as HTMLElement;
      const nav = document.querySelector('.pathway-detail-nav') as HTMLElement;
      const about = document.getElementById('about') as HTMLElement;
      const credentials = document.getElementById('credentials') as HTMLElement;

      expect(page.style.getPropertyValue('--pathway-detail-nav-height')).toBe('');
      setSectionTop(about, 100);
      setSectionTop(credentials, 56);
      fireWindowEvent('scroll');

      expectCurrentSection('credentials');

      jest.spyOn(nav, 'getBoundingClientRect').mockReturnValue({
        top: 40,
        bottom: 188,
        height: 148,
      } as DOMRect);

      fireWindowEvent('resize');

      expect(page.style.getPropertyValue('--pathway-detail-nav-height')).toBe('148px');
    });

    it('stops listening after unmount', async () => {
      const { unmount } = await renderPathwayDetailPage();
      const credentials = document.getElementById('credentials') as HTMLElement;
      unmount();

      window.history.replaceState(null, '', '/catalog/pathways/pathway-1');
      const replaceState = jest.spyOn(window.history, 'replaceState');
      setSectionTop(credentials, 56);
      fireWindowEvent('scroll');
      fireWindowEvent('resize');

      expect(replaceState).not.toHaveBeenCalled();
    });

    it('activates credentials at the bottom when its top never reaches the sticky boundary', async () => {
      await renderPathwayDetailPage();
      const about = document.getElementById('about') as HTMLElement;
      const credentials = document.getElementById('credentials') as HTMLElement;
      const restorePageMetrics = installPageMetrics(1000, 768, 1768);

      try {
        setSectionTop(about, -250);
        setSectionTop(credentials, 400);
        fireWindowEvent('scroll');

        expectCurrentSection('credentials');
        expect(window.location.hash).toBe('#credentials');
        expectShareUrlsOnCurrentAddress();
      } finally {
        restorePageMetrics();
      }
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
        { label: 'desktop', stickyHeight: 148 },
        { label: 'mobile', stickyHeight: 220 },
      ])(
        'realigns a first click after the sticky summary grows on $label',
        async ({ stickyHeight }) => {
          await renderPathwayDetailPage();
          const nav = document.querySelector('.pathway-detail-nav') as HTMLElement;
          const page = document.querySelector('.pathway-detail-page') as HTMLElement;
          const credentials = document.getElementById('credentials') as HTMLElement;
          const offsetsAtScroll: string[] = [];
          let scrolled = false;

          jest.spyOn(nav, 'getBoundingClientRect').mockImplementation(() => {
            const summaryMounted = nav.querySelector('.pathway-detail-nav-summary') !== null;
            if (summaryMounted) {
              return { top: -1, bottom: stickyHeight, height: stickyHeight } as DOMRect;
            }
            return scrolled
              ? ({ top: 0, bottom: 56, height: 56 } as DOMRect)
              : ({ top: 200, bottom: 256, height: 56 } as DOMRect);
          });
          scrollIntoView.mockImplementation(() => {
            offsetsAtScroll.push(page.style.getPropertyValue('--pathway-detail-nav-height'));
            scrolled = true;
          });

          await userEvent.click(sectionLink('credentials'));
          expect(scrollIntoView).toHaveBeenCalledTimes(1);
          expect(scrollIntoView.mock.instances[0]).toBe(credentials);
          expect(window.location.hash).toBe('#credentials');

          fireWindowEvent('scroll');

          expect(document.querySelector('.pathway-detail-nav-summary')).toBeInTheDocument();
          expect(page.style.getPropertyValue('--pathway-detail-nav-height')).toBe(`${stickyHeight}px`);
          expect(scrollIntoView).toHaveBeenCalledTimes(2);
          expect(scrollIntoView.mock.instances).toEqual([credentials, credentials]);
          scrollIntoView.mock.calls.forEach(([options]) => {
            expect(options).toEqual({ block: 'start', behavior: 'instant' });
          });
          expect(offsetsAtScroll).toEqual(['56px', `${stickyHeight}px`]);
          expectCurrentSection('credentials');
          expectShareUrlsOnCurrentAddress();
        },
      );

      it('aligns an initial #credentials deep link after the sticky summary grows', async () => {
        window.history.replaceState(null, '', '/catalog/pathways/pathway-1#credentials');
        const offsetsAtScroll: string[] = [];
        let scrolled = false;
        const originalGetBoundingClientRect = Element.prototype.getBoundingClientRect;
        jest.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
          if (!this.classList?.contains('pathway-detail-nav')) {
            return originalGetBoundingClientRect.call(this);
          }
          const summaryMounted = document.querySelector('.pathway-detail-nav-summary') !== null;
          if (summaryMounted) {
            return { top: -1, bottom: 148, height: 148 } as DOMRect;
          }
          return scrolled
            ? ({ top: 0, bottom: 56, height: 56 } as DOMRect)
            : ({ top: 200, bottom: 256, height: 56 } as DOMRect);
        });
        scrollIntoView.mockImplementation(() => {
          const page = document.querySelector<HTMLElement>('.pathway-detail-page');
          offsetsAtScroll.push(page?.style.getPropertyValue('--pathway-detail-nav-height') ?? '');
          scrolled = true;
        });

        await renderPathwayDetailPage();
        await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(2));

        const credentials = document.getElementById('credentials') as HTMLElement;
        const page = document.querySelector('.pathway-detail-page') as HTMLElement;
        expect(document.querySelector('.pathway-detail-nav-summary')).toBeInTheDocument();
        expect(page.style.getPropertyValue('--pathway-detail-nav-height')).toBe('148px');
        expect(scrollIntoView.mock.instances).toEqual([credentials, credentials]);
        expect(offsetsAtScroll).toEqual(['56px', '148px']);
        expectCurrentSection('credentials');
        expect(window.location.hash).toBe('#credentials');
      });

      it('keeps an initial #credentials deep link until the user scrolls to About', async () => {
        window.history.replaceState(null, '', '/catalog/pathways/pathway-1#credentials');
        await renderPathwayDetailPage();
        const about = document.getElementById('about') as HTMLElement;
        const credentials = document.getElementById('credentials') as HTMLElement;

        expect(scrollIntoView.mock.instances[0]).toBe(credentials);
        expectCurrentSection('credentials');
        expect(window.location.hash).toBe('#credentials');

        setSectionTop(about, 56);
        setSectionTop(credentials, 800);
        fireWindowEvent('scroll');

        expectCurrentSection('about');
        expect(window.location.hash).toBe('#about');
        expectShareUrlsOnCurrentAddress();
      });

      it('does nothing without a page layout or when the deep-link target is missing', () => {
        const { result, unmount } = renderHook(() => usePathwayNavigation());

        expect(result.current.isNavSticky).toBe(false);
        expect(result.current.activeSection).toBe('about');
        unmount();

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
          } finally {
            hook.unmount();
          }
        } finally {
          fixture.unmount();
        }
      });
    });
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
