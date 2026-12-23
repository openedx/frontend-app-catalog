import {
  AccessTimeFilled as AccessTimeFilledIcon,
  Event as EventIcon,
  Info as InfoIcon,
} from '@openedx/paragon/icons';

import { formatDate, type IntlShape } from '@src/utils';
import { SIDEBAR_DETAIL_KEYS } from './constants';
import type { CourseAboutData } from '../../types';
import messages from './messages';

const formatOptionalDate = (date: string | null | undefined, intl: IntlShape) => (
  date ? formatDate(date, intl) : ''
);

/**
 * Generates an array of sidebar detail objects for course information display.
 * Each detail object contains metadata about a specific course attribute.
*/
export const getSidebarDetails = (
  intl: IntlShape,
  courseAboutData: CourseAboutData,
) => [
  {
    key: SIDEBAR_DETAIL_KEYS.COURSE_NUMBER,
    icon: InfoIcon,
    label: intl.formatMessage(messages.courseNumber),
    value: courseAboutData.displayNumberWithDefault,
    show: true,
  },
  {
    key: SIDEBAR_DETAIL_KEYS.START_DATE,
    icon: EventIcon,
    label: intl.formatMessage(messages.classesStart),
    value: formatOptionalDate(courseAboutData.advertisedStart || courseAboutData.start, intl),
    show: !courseAboutData.startDateIsStillDefault && !!(courseAboutData.advertisedStart || courseAboutData.start),
  },
  {
    key: SIDEBAR_DETAIL_KEYS.END_DATE,
    icon: EventIcon,
    label: intl.formatMessage(messages.classesEnd),
    value: formatOptionalDate(courseAboutData.end, intl),
    show: !!courseAboutData.end,
  },
  {
    key: SIDEBAR_DETAIL_KEYS.EFFORT,
    icon: AccessTimeFilledIcon,
    label: intl.formatMessage(messages.estimatedEffort),
    value: courseAboutData.effort,
    show: !!courseAboutData.effort,
  },
  {
    key: SIDEBAR_DETAIL_KEYS.REQUIREMENTS,
    icon: InfoIcon,
    label: intl.formatMessage(messages.requirements),
    value: courseAboutData.requirements,
    show: !!courseAboutData?.requirements,
  },
];
