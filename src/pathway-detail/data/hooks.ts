import { useQuery } from '@tanstack/react-query';

import { fetchPathwayDetail } from './api';

/** Disabled while the id is blank so a missing route parameter renders not-found. */
export const usePathwayDetail = (pathwayId: string) => useQuery({
  queryKey: ['pathwayDetail', pathwayId],
  queryFn: () => fetchPathwayDetail(pathwayId),
  enabled: Boolean(pathwayId.trim()),
});
