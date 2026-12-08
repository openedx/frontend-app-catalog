import { Link } from 'react-router-dom';
import {
  Card, useMediaQuery, breakpoints,
} from '@openedx/paragon';
import { resolveRouteByRole, useIntl } from '@openedx/frontend-base';

import placeholderImage from '@src/assets/images/placeholder-image.svg';
import { courseAboutRole } from '@src/constants';

import CatalogCardBadge from '../catalog-card-badge';
import CatalogCardTitle from '../catalog-card-title';
import type { CourseCardProps } from './types';
import messages from './messages';
import { getFullImageUrl, getStartDateDisplay } from './utils';

export const CourseCard = ({
  isLoading,
  courseId,
  courseOrg,
  courseName,
  courseNumber,
  courseImageUrl,
  courseStartDate,
  courseAdvertisedStart,
}: CourseCardProps) => {
  const intl = useIntl();
  const isExtraSmall = useMediaQuery({ maxWidth: breakpoints.small.maxWidth });

  const startDateDisplay = (courseStartDate || courseAdvertisedStart) ? getStartDateDisplay({
    start: courseStartDate,
    advertisedStart: courseAdvertisedStart,
  }, intl) : null;

  const courseAboutUrl = courseId
    ? resolveRouteByRole(courseAboutRole, { courseId })?.url
    : undefined;

  return (
    <Card
      as={courseAboutUrl ? Link : 'div'}
      to={courseAboutUrl}
      // TODO: Temporary use of `d-flex` to fix alignment. Remove once the related Paragon issue
      // (https://github.com/openedx/paragon/issues/3792) is resolved.
      className={`d-flex ${isExtraSmall ? 'w-100' : ''}`}
      isClickable={!isLoading}
      isLoading={isLoading}
      data-testid="course-card"
    >
      <Card.ImageCap
        src={courseImageUrl ? getFullImageUrl(courseImageUrl) : placeholderImage}
        fallbackSrc={placeholderImage}
        srcAlt={`${courseName} ${courseNumber}`}
        skeletonDuringImageLoad
      />
      {!isLoading && (
        <CatalogCardBadge
          className="bg-light-500 text-dark-900"
          label={intl.formatMessage(messages.course)}
        />
      )}
      <Card.Header
        title={(
          <CatalogCardTitle org={courseOrg}>
            {courseName}
          </CatalogCardTitle>
        )}
        subtitle={courseNumber}
        size="sm"
      />
      <Card.Section />
      <Card.Footer textElement={startDateDisplay && intl.formatMessage(messages.startDate, {
        startDate: startDateDisplay,
      })}
      />
    </Card>
  );
};
