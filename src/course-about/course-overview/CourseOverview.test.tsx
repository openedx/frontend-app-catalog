import { render, screen } from '@testing-library/react';
import { getAuthenticatedUser, getSiteConfig, IntlProvider } from '@openedx/frontend-base';

import placeholderImage from '@src/assets/images/placeholder-image.svg';

import messages from '../messages';
import { CourseOverview as ActualCourseOverview } from '.';

jest.mock('@openedx/frontend-base', () => ({
  ...jest.requireActual('@openedx/frontend-base'),
  getAuthenticatedUser: jest.fn(),
}));

const mockGetAuthenticatedUser = getAuthenticatedUser as jest.Mock;

const mockCourseId = 'course-v1:TestX+Test101+2023';

const CourseOverview = (props: React.ComponentProps<typeof ActualCourseOverview>) => (
  <IntlProvider locale="en"><ActualCourseOverview {...props} /></IntlProvider>
);

describe('CourseOverview', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetAuthenticatedUser.mockReturnValue(null);
  });

  describe('Content rendering', () => {
    it('renders overview content when provided', () => {
      const overviewText = 'Course overview content';
      const overviewData = `<p>${overviewText}</p>`;

      render(<CourseOverview overviewData={overviewData} courseId={mockCourseId} />);
      expect(screen.getByText(overviewText)).toBeInTheDocument();
    });

    it('renders nothing for non-staff users', () => {
      const { container } = render(<CourseOverview overviewData="" courseId={mockCourseId} />);

      expect(container.firstChild).toBeNull();
    });

    it('renders Studio button for global staff users', () => {
      mockGetAuthenticatedUser.mockReturnValue({ administrator: true });

      render(<CourseOverview overviewData=" " courseId={mockCourseId} />);

      const studioButton = screen.getByRole('link', {
        name: messages.viewAboutPageInStudio.defaultMessage,
      });

      expect(studioButton).toBeInTheDocument();
      expect(studioButton).toHaveAttribute(
        'href',
        `${getSiteConfig().cmsBaseUrl}/settings/details/${mockCourseId}`,
      );
    });

    it('processes overview content to replace image paths', () => {
      const overviewData = '<img src="/static/images/test.jpg" alt="Test" />';
      render(<CourseOverview overviewData={overviewData} courseId={mockCourseId} />);

      const img = screen.getByAltText('Test');
      expect(img).toHaveAttribute('src', `${getSiteConfig().lmsBaseUrl}/static/images/test.jpg`);
    });

    it('processes overview content with asset paths', () => {
      const overviewData = '<img src="/asset/test.jpg" alt="Test" />';
      render(<CourseOverview overviewData={overviewData} courseId={mockCourseId} />);

      const img = screen.getByAltText('Test');
      expect(img).toHaveAttribute('src', `${getSiteConfig().lmsBaseUrl}/asset/test.jpg`);
    });

    it('falls back to the placeholder for an image with no path', () => {
      const overviewData = '<img src="" alt="Empty" />';
      render(<CourseOverview overviewData={overviewData} courseId={mockCourseId} />);

      expect(screen.getByAltText('Empty')).toHaveAttribute('src', placeholderImage);
    });

    it('leaves an already-absolute image path unchanged', () => {
      const overviewData = '<img src="https://cdn.example.com/test.jpg" alt="Remote" />';
      render(<CourseOverview overviewData={overviewData} courseId={mockCourseId} />);

      expect(screen.getByAltText('Remote')).toHaveAttribute('src', 'https://cdn.example.com/test.jpg');
    });
  });

  describe('Hidden actions mode', () => {
    it('keeps overview content visible, shows no Studio link even for staff, and skips the auth lookup', () => {
      mockGetAuthenticatedUser.mockReturnValue({ administrator: true });
      render(<CourseOverview overviewData="<p>Content</p>" courseId={mockCourseId} hideActions />);

      expect(screen.getByText('Content')).toBeInTheDocument();
      expect(screen.queryByRole('link', {
        name: messages.viewAboutPageInStudio.defaultMessage,
      })).not.toBeInTheDocument();
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
      expect(mockGetAuthenticatedUser).not.toHaveBeenCalled();
    });
  });

  describe('Global staff features', () => {
    it('shows Studio button for global staff user', () => {
      mockGetAuthenticatedUser.mockReturnValue({ administrator: true });
      render(<CourseOverview overviewData="<p>Content</p>" courseId={mockCourseId} />);

      const studioButton = screen.getByRole('link', {
        name: messages.viewAboutPageInStudio.defaultMessage,
      });
      expect(studioButton).toBeInTheDocument();
      expect(studioButton).toHaveAttribute(
        'href',
        `${getSiteConfig().cmsBaseUrl}/settings/details/${mockCourseId}`,
      );
    });

    it('hides Studio button for non-staff user', () => {
      mockGetAuthenticatedUser.mockReturnValue(null);
      render(<CourseOverview overviewData="<p>Content</p>" courseId={mockCourseId} />);

      expect(
        screen.queryByRole('link', {
          name: messages.viewAboutPageInStudio.defaultMessage,
        }),
      ).not.toBeInTheDocument();
    });

    it('hides Studio button for authenticated user without administrator role', () => {
      mockGetAuthenticatedUser.mockReturnValue({ username: 'testuser', administrator: false });
      render(<CourseOverview overviewData="<p>Content</p>" courseId={mockCourseId} />);

      expect(
        screen.queryByRole('link', {
          name: messages.viewAboutPageInStudio.defaultMessage,
        }),
      ).not.toBeInTheDocument();
    });
  });
});
