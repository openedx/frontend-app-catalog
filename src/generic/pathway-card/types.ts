export interface PathwayContent {
  displayName: string;
}

export interface PathwayData {
  org: string;
  itemCount: number;
  imageUrl?: string;
  start?: string;
  advertisedStart?: string;
  category: string;
  categoryLabel: string;
  categoryBackgroundColor: string;
  categoryTextColor: string;
  content: PathwayContent;
}

export interface Pathway {
  id: string;
  index?: string;
  type: 'pathway';
  data: PathwayData;
}

/**
 * Props the pathway cards render from: a pathway result flattened into card
 * props. Derived from `PathwayData` so the card and the two slot contracts
 * stay in sync.
 */
export interface PathwayCardProps {
  pathwayId: Pathway['id'];
  name: PathwayData['content']['displayName'];
  org: PathwayData['org'];
  itemCount: PathwayData['itemCount'];
  imageUrl?: PathwayData['imageUrl'];
  startDate?: PathwayData['start'];
  advertisedStart?: PathwayData['advertisedStart'];
  category: PathwayData['category'];
  categoryLabel: PathwayData['categoryLabel'];
  categoryBackgroundColor: PathwayData['categoryBackgroundColor'];
  categoryTextColor: PathwayData['categoryTextColor'];
}
