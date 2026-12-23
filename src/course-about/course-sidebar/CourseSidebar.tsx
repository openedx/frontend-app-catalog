import { Card } from '@openedx/paragon';

import SidebarSocial from './sidebar-social/SidebarSocial';
import SidebarDetails from './sidebar-details/SidebarDetails';
import type { CourseAboutShareProps } from '../types';

const CourseSidebar = ({ courseAboutData, shareTarget }: CourseAboutShareProps) => (
  <Card>
    <Card.Section className="p-0">
      {shareTarget?.kind !== 'hidden' && (
        <SidebarSocial courseAboutData={courseAboutData} shareTarget={shareTarget} />
      )}
      <SidebarDetails courseAboutData={courseAboutData} />
    </Card.Section>
  </Card>
);

export default CourseSidebar;
