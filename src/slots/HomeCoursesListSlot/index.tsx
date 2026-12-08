import { Slot } from '@openedx/frontend-base';

import CatalogList from '@src/home/components/catalog-list/CatalogList';

const HomeCoursesListSlot = () => (
  <Slot id="org.openedx.frontend.slot.catalog.homeCoursesList.v1">
    <CatalogList />
  </Slot>
);

export default HomeCoursesListSlot;
