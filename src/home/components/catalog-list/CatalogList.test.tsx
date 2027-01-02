import {
  cleanup, render, screen, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useNavigate } from 'react-router';
import { getAppConfig, IntlProvider } from '@openedx/frontend-base';

import catalogApp from '@src/app';
import { appId } from '@src/constants';
import { mockCatalogSearchResponse, mockCourseResults, mockPathwayResults } from '@src/__mocks__';
import { useCatalogSearch } from '@src/data/catalog-search/hooks';
import type { Course } from '@src/generic/course-card/types';
import { DEFAULT_COURSES_COUNT } from '@src/home/constants';
import ActualCatalogList from './CatalogList';

import messages from './messages';

const COURSES_URL = '/courses';

jest.mock('@openedx/frontend-base', () => ({
  ...jest.requireActual('@openedx/frontend-base'),
  ErrorPage: ({ message }: { message: string }) => (
    <div data-testid="error-page">{message}</div>
  ),
  getAppConfig: jest.fn(),
  getUrlByRouteRole: jest.fn(() => COURSES_URL),
}));

jest.mock('react-router', () => ({
  ...jest.requireActual('react-router'),
  useNavigate: jest.fn(),
}));

jest.mock('@src/data/catalog-search/hooks', () => ({
  useCatalogSearch: jest.fn(),
}));

const { getAppConfig: actualGetAppConfig } = jest.requireActual('@openedx/frontend-base');
const mockedGetAppConfig = getAppConfig as jest.Mock;
const mockedUseNavigate = useNavigate as jest.Mock;
const mockUseCatalogSearch = useCatalogSearch as jest.Mock;

const CatalogList = () => (
  <IntlProvider locale="en"><MemoryRouter><ActualCatalogList /></MemoryRouter></IntlProvider>
);

beforeEach(() => {
  mockedGetAppConfig.mockImplementation(actualGetAppConfig);
  mockedUseNavigate.mockReturnValue(jest.fn());
});

afterEach(() => {
  jest.clearAllMocks();
  cleanup();
});

describe('<CatalogList />', () => {
  it('shows loading state', () => {
    mockUseCatalogSearch.mockReturnValue({
      isLoading: true,
      isError: false,
      data: null,
    });

    render(<CatalogList />);

    expect(screen.getByTestId('catalog-list-loading')).toBeInTheDocument();
  });

  it('shows correct number of skeleton cards based on max courses config', () => {
    mockUseCatalogSearch.mockReturnValue({
      isLoading: true,
      isError: false,
      data: null,
    });

    mockedGetAppConfig.mockReturnValue({
      ...actualGetAppConfig(appId),
      HOMEPAGE_COURSE_MAX: 2,
    });

    render(<CatalogList />);

    expect(screen.getAllByTestId('course-card')).toHaveLength(2);
    // Each CourseCard creates 4 skeleton elements (image, header, section, footer)
    // So 2 cards × 4 skeletons = 8 total skeleton elements
    expect(document.querySelectorAll('.react-loading-skeleton')).toHaveLength(8);
  });

  it('shows the app default number of skeleton cards when the site configures nothing', () => {
    mockUseCatalogSearch.mockReturnValue({
      isLoading: true,
      isError: false,
      data: null,
    });

    mockedGetAppConfig.mockReturnValue(catalogApp.defaultConfig);

    render(<CatalogList />);

    expect(screen.getByTestId('catalog-list-loading')).toBeInTheDocument();

    expect(screen.getAllByTestId('course-card')).toHaveLength(9);
    // Each CourseCard creates 4 skeleton elements (image, header, section, footer)
    // So 9 cards × 4 skeletons = 36 total skeleton elements
    expect(document.querySelectorAll('.react-loading-skeleton')).toHaveLength(36);
  });

  it('falls back to the app default when the site configures a null max', () => {
    mockUseCatalogSearch.mockReturnValue({
      isLoading: true,
      isError: false,
      data: null,
    });

    mockedGetAppConfig.mockReturnValue({
      ...actualGetAppConfig(appId),
      HOMEPAGE_COURSE_MAX: null,
    });

    render(<CatalogList />);

    expect(mockUseCatalogSearch).toHaveBeenCalledWith(
      expect.objectContaining({ pageSize: DEFAULT_COURSES_COUNT }),
    );
    expect(screen.getAllByTestId('course-card')).toHaveLength(DEFAULT_COURSES_COUNT);
  });

  it('shows empty courses state', () => {
    mockUseCatalogSearch.mockReturnValue({
      isLoading: false,
      isError: false,
      data: {
        ...mockCatalogSearchResponse,
        results: [],
      },
    });

    render(<CatalogList />);
    const infoAlert = screen.getByRole('alert');
    expect(within(infoAlert).getByText(messages.noItemsAvailable.defaultMessage)).toBeInTheDocument();
    expect(within(infoAlert).getByText(messages.noItemsAvailableMessage.defaultMessage)).toBeInTheDocument();
  });

  it('displays courses when data is available', () => {
    mockUseCatalogSearch.mockReturnValue({
      isLoading: false,
      isError: false,
      data: mockCatalogSearchResponse,
    });

    render(<CatalogList />);
    mockCatalogSearchResponse.results.forEach(item => {
      expect(screen.getByText(item.data.content.displayName)).toBeInTheDocument();
    });
  });

  it('renders pathway results with the pathway card', () => {
    const genericCourse: Course = {
      id: 'course-v1:dev+999+2025',
      type: 'course',
      data: {
        id: 'course-v1:dev+999+2025',
        course: 'course-v1:dev+999+2025',
        content: { displayName: 'Generic course', number: '999' },
        imageUrl: '/course.jpg',
        start: '2030-01-01T00:00:00',
        number: '999',
        org: 'dev',
        modes: ['audit'],
        language: 'en',
        catalogVisibility: 'both',
      },
    };

    mockUseCatalogSearch.mockReturnValue({
      isLoading: false,
      isError: false,
      data: {
        ...mockCatalogSearchResponse,
        results: [...mockCatalogSearchResponse.results, genericCourse],
        total: mockCatalogSearchResponse.total + 1,
      },
    });

    render(<CatalogList />);

    expect(screen.getAllByTestId('course-card')).toHaveLength(mockCourseResults.length + 1);
    expect(screen.getAllByTestId('pathway-card')).toHaveLength(mockPathwayResults.length);
    mockCatalogSearchResponse.results.forEach(result => {
      expect(screen.getByText(result.data.content.displayName)).toBeInTheDocument();
    });
    expect(screen.getByText(genericCourse.data.content.displayName)).toBeInTheDocument();
  });

  it('shows "View All Courses" button when more courses are available than max', async () => {
    const mockNavigate = jest.fn();
    mockedUseNavigate.mockReturnValue(mockNavigate);

    mockUseCatalogSearch.mockReturnValue({
      isLoading: false,
      isError: false,
      data: mockCatalogSearchResponse,
    });

    mockedGetAppConfig.mockReturnValue({
      ...actualGetAppConfig(appId),
      HOMEPAGE_COURSE_MAX: 1,
    });

    render(<CatalogList />);
    const button = screen.getByText(messages.viewAllCoursesButton.defaultMessage);

    expect(button).toBeInTheDocument();
    await userEvent.click(button);
    expect(mockNavigate).toHaveBeenCalledWith(COURSES_URL);
  });

  it('does not show "View All Courses" button when courses ≤ max', () => {
    mockUseCatalogSearch.mockReturnValue({
      isLoading: false,
      isError: false,
      data: mockCatalogSearchResponse,
    });

    mockedGetAppConfig.mockReturnValue({
      ...actualGetAppConfig(appId),
      HOMEPAGE_COURSE_MAX: mockCatalogSearchResponse.total,
    });

    render(<CatalogList />);
    expect(screen.queryByText(messages.viewAllCoursesButton.defaultMessage)).not.toBeInTheDocument();
  });

  it('shows error state when courses loading fails', () => {
    mockUseCatalogSearch.mockReturnValue({
      isLoading: false,
      isError: true,
      data: null,
    });

    render(<CatalogList />);

    const alert = screen.getByRole('alert');
    expect(alert).toHaveClass('alert-danger');

    const errorPage = screen.getByTestId('error-page');
    expect(errorPage).toHaveTextContent(
      messages.errorMessage.defaultMessage.replace('{supportEmail}', getAppConfig(appId).INFO_EMAIL as string),
    );
  });

  it('returns null when NON_BROWSABLE_COURSES is enabled', () => {
    mockUseCatalogSearch.mockReturnValue({
      isLoading: false,
      isError: false,
      data: mockCatalogSearchResponse,
    });

    mockedGetAppConfig.mockReturnValue({
      ...actualGetAppConfig(appId),
      NON_BROWSABLE_COURSES: true,
    });

    const { container } = render(<CatalogList />);
    expect(container.firstChild).toBeNull();
  });

  it('renders the list when NON_BROWSABLE_COURSES is string "false"', () => {
    mockUseCatalogSearch.mockReturnValue({
      isLoading: false,
      isError: false,
      data: mockCatalogSearchResponse,
    });

    mockedGetAppConfig.mockReturnValue({
      ...actualGetAppConfig(appId),
      // Simulates hand-written config where a boolean key is mistakenly a string.
      NON_BROWSABLE_COURSES: 'false' as unknown as boolean,
    });

    render(<CatalogList />);
    expect(screen.getByTestId('catalog-list')).toBeInTheDocument();
  });

  it('renders the list when NON_BROWSABLE_COURSES is string "true"', () => {
    mockUseCatalogSearch.mockReturnValue({
      isLoading: false,
      isError: false,
      data: mockCatalogSearchResponse,
    });

    mockedGetAppConfig.mockReturnValue({
      ...actualGetAppConfig(appId),
      NON_BROWSABLE_COURSES: 'true' as unknown as boolean,
    });

    render(<CatalogList />);
    expect(screen.getByTestId('catalog-list')).toBeInTheDocument();
  });

  it.each([false, undefined])(
    'renders the list when NON_BROWSABLE_COURSES is %p',
    (value) => {
      mockUseCatalogSearch.mockReturnValue({
        isLoading: false,
        isError: false,
        data: mockCatalogSearchResponse,
      });

      mockedGetAppConfig.mockReturnValue({
        ...actualGetAppConfig(appId),
        NON_BROWSABLE_COURSES: value,
      });

      render(<CatalogList />);
      expect(screen.getByTestId('catalog-list')).toBeInTheDocument();
    },
  );
});
