import { useState } from 'react';
import {
  Button, Collapsible, Icon, Stack,
} from '@openedx/paragon';
import {
  AccessTimeFilled as AccessTimeFilledIcon,
  Add as AddIcon,
  Article,
  ExpandLess,
  ExpandMore,
  Remove as RemoveIcon,
  Shuffle,
  WorkspacePremium,
} from '@openedx/paragon/icons';
import { FormattedMessage, useIntl } from '@openedx/frontend-base';

import { PathwayCourseModal } from './PathwayCourseModal';
import { INITIAL_VISIBLE_COUNT } from './sections';
import messages from './messages';
import type { PathwayCourse, PathwayDetailData } from './types';

const renderCourseTitle = (course: PathwayCourse) => {
  const { kind, count } = course.credential;
  const isBadge = kind === 'badge';

  return (
    <span className="pathway-detail-course-title d-flex flex-column gap-1 mx-3">
      <strong>{course.title}</strong>
      <span className="pathway-detail-course-meta d-flex align-items-center flex-wrap gap-2 text-muted small">
        <span className="d-inline-flex align-items-center gap-1">
          <Icon src={AccessTimeFilledIcon} size="sm" className="text-info-800" />
          {course.duration}
        </span>
        <span className="d-inline-flex align-items-center gap-1">
          <span aria-hidden="true">·</span>
          {course.pace}
        </span>
        <span className="d-inline-flex align-items-center gap-1">
          <Icon src={isBadge ? WorkspacePremium : Article} size="sm" className="text-info-800" />
          <FormattedMessage {...(isBadge ? messages.badgeCount : messages.certificateCount)} values={{ count }} />
        </span>
      </span>
    </span>
  );
};

interface PathwayCourseDisclosureProps {
  course: PathwayCourse;
  onLearnMore: (course: PathwayCourse) => void;
}

/**
 * One course row that opens in place
 */
const PathwayCourseDisclosure = ({ course, onLearnMore }: PathwayCourseDisclosureProps) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Collapsible
      // No side padding here: the trigger's expanded border-bottom is the
      // card-wide divider, so it must reach both edges of the card.
      className={isOpen ? 'py-2 bg-light-200' : 'py-2'}
      styling="card"
      open={isOpen}
      onToggle={setIsOpen}
      iconWhenClosed={<Icon src={AddIcon} />}
      iconWhenOpen={<Icon src={RemoveIcon} />}
      title={renderCourseTitle(course)}
    >
      <p className="m-3">{course.shortDescription}</p>
      <Button className="m-3" variant="primary" size="sm" onClick={() => onLearnMore(course)}>
        <FormattedMessage {...messages.learnMoreBtn} />
      </Button>
    </Collapsible>
  );
};

interface PathwayAboutSectionProps {
  pathway: PathwayDetailData;
}

export const PathwayAboutSection = ({ pathway }: PathwayAboutSectionProps) => {
  const intl = useIntl();
  const [showAllCourses, setShowAllCourses] = useState(false);
  // The course whose Learn-more modal is open; null keeps the dialog closed.
  // Deliberately section-local state: the modal never touches the URL or history.
  const [selectedCourse, setSelectedCourse] = useState<PathwayCourse | null>(null);

  const visibleCourses = pathway.courses.slice(0, showAllCourses ? undefined : INITIAL_VISIBLE_COUNT);

  return (
    <>
      <section id="about" className="pathway-detail-section d-flex flex-column gap-3">
        <h2 className="h3 mb-2">{intl.formatMessage(messages.aboutHeading)}</h2>
        {pathway.about.map((paragraph, index) => (
          // Plain copy paragraphs have no stable id; the list is static and never reordered.
          // eslint-disable-next-line react/no-array-index-key
          <p key={index}>{paragraph}</p>
        ))}
        <Stack direction="horizontal" gap={2}>
          <Icon className="bg-info-200 text-info-800" src={Shuffle} size="sm" />
          {/* One flex item: the rich-text result is an array of pieces, and a bare
              array would let the Stack gap space out the sentence itself. */}
          <span>
            {intl.formatMessage(messages.completeCoursesNote, {
              count: pathway.courses.length,
              b: (chunks) => <strong>{chunks}</strong>,
            })}
          </span>
        </Stack>
        <Stack id="pathway-courses-list" direction="vertical" gap={2}>
          {visibleCourses.map((course) => (
            <PathwayCourseDisclosure
              key={course.id}
              course={course}
              onLearnMore={setSelectedCourse}
            />
          ))}
        </Stack>
        {pathway.courses.length > INITIAL_VISIBLE_COUNT && (
          <div className="d-flex justify-content-center">
            <Button
              variant="link"
              className="text-body"
              aria-expanded={showAllCourses}
              aria-controls="pathway-courses-list"
              iconAfter={showAllCourses ? ExpandLess : ExpandMore}
              onClick={() => setShowAllCourses((current) => !current)}
            >
              {intl.formatMessage(showAllCourses ? messages.seeLessBtn : messages.seeMoreBtn)}
            </Button>
          </div>
        )}
      </section>
      <PathwayCourseModal
        pathwayName={pathway.name}
        course={selectedCourse}
        onClose={() => setSelectedCourse(null)}
      />
    </>
  );
};
