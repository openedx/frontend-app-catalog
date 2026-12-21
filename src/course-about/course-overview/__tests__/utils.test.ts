import { getSiteConfig } from '@openedx/frontend-base';

import placeholderImage from '@src/assets/images/placeholder-image.svg';

import { processOverviewContent } from '../utils';

describe('processOverviewContent', () => {
  it('rewrites the LMS image paths course authors use', () => {
    expect(processOverviewContent('<img src="/static/images/course.png">')).toBe(
      `<img src="${getSiteConfig().lmsBaseUrl}/static/images/course.png">`,
    );
    expect(processOverviewContent('<img src="/asset-v1:edX+Demo+2024+type@asset+block/course.png">')).toBe(
      `<img src="${getSiteConfig().lmsBaseUrl}/asset-v1:edX+Demo+2024+type@asset+block/course.png">`,
    );
  });

  it.each([
    'data:image/png;base64,AAAA',
    'blob:https://example.com/0c1f',
    '//cdn.example.com/course.png',
    'images/relative.png',
    'https://cdn.example.com/course.png',
  ])('leaves sources it cannot resolve untouched: %s', (src) => {
    const html = `<img src="${src}">`;
    expect(processOverviewContent(html)).toBe(html);
  });

  it('falls back to the placeholder for an empty source and returns empty content unchanged', () => {
    expect(processOverviewContent('<img src="" alt="Empty">')).toBe(
      `<img src="${placeholderImage}" alt="Empty">`,
    );
    expect(processOverviewContent('')).toBe('');
  });
});
