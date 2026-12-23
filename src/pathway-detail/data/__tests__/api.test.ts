import { mockPathwayDetailData } from '@src/__mocks__/pathway';

import { fetchPathwayDetail } from '../api';

describe('fetchPathwayDetail', () => {
  it('returns a copy of the shared sample record for each nonblank id', async () => {
    const [first, second] = await Promise.all([
      fetchPathwayDetail('pathway-1'),
      fetchPathwayDetail('pathway-2'),
    ]);

    expect(first).toMatchObject({
      ...mockPathwayDetailData,
      id: 'pathway-1',
    });
    expect(first).not.toBe(mockPathwayDetailData);
    expect(second?.id).toBe('pathway-2');
  });

  it('returns null for blank and whitespace-only ids', async () => {
    await expect(fetchPathwayDetail('')).resolves.toBeNull();
    await expect(fetchPathwayDetail('   ')).resolves.toBeNull();
  });
});
