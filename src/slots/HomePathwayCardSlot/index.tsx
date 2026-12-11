import { Slot } from '@openedx/frontend-base';

import { PathwayCard } from '@src/generic';
import type { Pathway, PathwayCardProps } from '@src/generic/pathway-card/types';

export type HomePathwayCardSlotProps = PathwayCardProps;

const HomePathwayCardSlot = ({
  original: pathwayData,
}: {
  original: Pathway;
}) => {
  const slotProps: HomePathwayCardSlotProps = {
    pathwayId: pathwayData.id,
    name: pathwayData.data.content.displayName,
    org: pathwayData.data.org,
    itemCount: pathwayData.data.itemCount,
    imageUrl: pathwayData.data.imageUrl,
    startDate: pathwayData.data.start,
    advertisedStart: pathwayData.data.advertisedStart,
    category: pathwayData.data.category,
    categoryLabel: pathwayData.data.categoryLabel,
    categoryBackgroundColor: pathwayData.data.categoryBackgroundColor,
    categoryTextColor: pathwayData.data.categoryTextColor,
  };

  return (
    <Slot
      id="org.openedx.frontend.slot.catalog.homePathwayCard.v1"
      {...slotProps}
    >
      <PathwayCard {...slotProps} />
    </Slot>
  );
};

export default HomePathwayCardSlot;
