import { mockPathwayDetailData } from '@src/__mocks__/pathway';

import { fetchPathwayDetail } from '../api';

describe('fetchPathwayDetail', () => {
  it('returns a copy of the shared sample record carrying the requested id', async () => {
    const record = await fetchPathwayDetail('pathway-1');

    expect(record).toMatchObject({
      ...mockPathwayDetailData,
      id: 'pathway-1',
    });
    expect(record).not.toBe(mockPathwayDetailData);
  });

  it('resolves each nonblank id independently', async () => {
    const [first, second] = await Promise.all([
      fetchPathwayDetail('pathway-1'),
      fetchPathwayDetail('pathway-2'),
    ]);

    expect(first?.id).toBe('pathway-1');
    expect(second?.id).toBe('pathway-2');
  });

  it('returns null for blank and whitespace-only ids', async () => {
    await expect(fetchPathwayDetail('')).resolves.toBeNull();
    await expect(fetchPathwayDetail('   ')).resolves.toBeNull();
  });
});
