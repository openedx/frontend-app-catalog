import { Alert, ModalDialog } from '@openedx/paragon';
import { resolveRouteByRole, useIntl } from '@openedx/frontend-base';

import CourseAboutBody from '@src/course-about/CourseAboutBody';
import { useCourseAboutData } from '@src/course-about/data/hooks';
import courseAboutMessages from '@src/course-about/messages';
import { getStringConfig } from '@src/config';
import { courseAboutRole } from '@src/constants';
import { LoadingSpinner } from '@src/generic';
import { mockCourseAboutResponse } from '@src/__mocks__/courseAbout';
import { mockPathwayDetailData } from '@src/__mocks__/pathway';

import messages from './messages';
import type { PathwayCourse } from './types';

/** Course IDs defined by the static pathway fixture. */
const fixtureCourseIds = new Set(mockPathwayDetailData.courses.map(({ id }) => id));

// Null when the site has no route: the share-link resolver then hides the share controls instead of sharing the pathway URL.
const getCourseAboutUrl = (course: PathwayCourse): string | null => (
  resolveRouteByRole(courseAboutRole, { courseId: course.id })?.url ?? null
);

interface PathwayCourseModalContentProps {
  course: PathwayCourse;
  shareUrl: string | null;
}

// Mounted only while open, so a closed dialog makes no request.
const PathwayCourseModalFetchedContent = ({ course, shareUrl }: PathwayCourseModalContentProps) => {
  const intl = useIntl();
  const { data: courseAboutData, isPending } = useCourseAboutData(course.id);

  // Pending, not isLoading: an offline query has no data and no error yet.
  if (isPending) {
    return <LoadingSpinner />;
  }

  // A failed background refetch keeps cached data; with nothing to show, failure and an empty result both render the error.
  if (!courseAboutData) {
    return (
      <Alert variant="danger">
        {intl.formatMessage(courseAboutMessages.errorMessage, {
          supportEmail: getStringConfig('INFO_EMAIL'),
        })}
      </Alert>
    );
  }

  return <CourseAboutBody courseAboutData={courseAboutData} hideActions shareUrl={shareUrl} />;
};

const PathwayCourseModalContent = ({ course, shareUrl }: PathwayCourseModalContentProps) => {
  if (fixtureCourseIds.has(course.id)) {
    // shortcut: every fixture course ID renders the shared fixture without fetching, so the standalone page's cache stays untouched; pathway IDs are static slugs the LMS cannot resolve; drop this when the pathway API supplies real LMS course IDs.
    return (
      <CourseAboutBody
        courseAboutData={{ ...mockCourseAboutResponse, id: course.id }}
        hideActions
        shareUrl={shareUrl}
      />
    );
  }

  return <PathwayCourseModalFetchedContent course={course} shareUrl={shareUrl} />;
};

interface PathwayCourseModalProps {
  pathwayName: string;
  /** The course shown in the dialog; null keeps it closed. */
  course: PathwayCourse | null;
  onClose: () => void;
}

export const PathwayCourseModal = ({ pathwayName, course, onClose }: PathwayCourseModalProps) => {
  const intl = useIntl();
  const courseShareUrl = course ? getCourseAboutUrl(course) : null;

  return (
    <ModalDialog
      title={course
        ? intl.formatMessage(messages.courseModalTitle, { courseTitle: course.title })
        : ''}
      isOpen={course !== null}
      onClose={onClose}
      size="xl"
      variant="dark"
      isOverflowVisible={false}
      // Near-full-screen below md; the default 80vh cap and scrollable body bound it on larger screens.
      isFullscreenOnMobile
    >
      {course && (
        <>
          <ModalDialog.Header className="bg-primary">
            {/* Not a heading: it only names the pathway context, not part of the heading outline. */}
            <ModalDialog.Title as="p">
              {intl.formatMessage(messages.courseModalContextBanner, {
                pathwayName: <strong>{pathwayName}</strong>,
              })}
            </ModalDialog.Title>
          </ModalDialog.Header>
          <ModalDialog.Body className="m-4">
            <PathwayCourseModalContent course={course} shareUrl={courseShareUrl} />
          </ModalDialog.Body>
        </>
      )}
    </ModalDialog>
  );
};
