import { Slot } from '@openedx/frontend-base';

import CourseSidebar from '@src/course-about/course-sidebar/CourseSidebar';
import type { CourseAboutShareProps } from '@src/course-about/types';
import { CURRENT_PAGE_SHARE_TARGET } from '@src/generic/share-links';

export type CourseAboutSidebarSlotProps = CourseAboutShareProps;

const CourseAboutSidebarSlot = ({
  courseAboutData,
  shareTarget = CURRENT_PAGE_SHARE_TARGET,
}: CourseAboutSidebarSlotProps) => (
  <Slot
    id="org.openedx.frontend.slot.catalog.courseAboutSidebar.v1"
    courseAboutData={courseAboutData}
    shareTarget={shareTarget}
  >
    <aside>
      <CourseSidebar courseAboutData={courseAboutData} shareTarget={shareTarget} />
    </aside>
  </Slot>
);

export default CourseAboutSidebarSlot;
