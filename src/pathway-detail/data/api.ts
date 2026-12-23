import { mockPathwayDetailData } from '@src/__mocks__/pathway';

import type { PathwayDetailData } from '../types';

// shortcut: bundled sample data, replace with the pathway API when its endpoint is available.
/** Never undefined: React Query only accepts null as successful data. */
export const fetchPathwayDetail = async (pathwayId: string): Promise<PathwayDetailData | null> => (
  pathwayId.trim() ? { ...mockPathwayDetailData, id: pathwayId } : null
);
