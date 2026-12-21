import { getSiteConfig } from '@openedx/frontend-base';

import placeholderImage from '@src/assets/images/placeholder-image.svg';

import { onImageLoadError, resolveImageUrl } from '..';

describe('course-image', () => {
  describe('resolveImageUrl', () => {
    it('falls back to the placeholder when there is no path', () => {
      expect(resolveImageUrl(undefined)).toBe(placeholderImage);
      expect(resolveImageUrl(null)).toBe(placeholderImage);
      expect(resolveImageUrl('')).toBe(placeholderImage);
    });

    it('prefixes the LMS base URL for a site-relative path', () => {
      const imagePath = '/asset/course.jpg';

      expect(resolveImageUrl(imagePath)).toBe(`${getSiteConfig().lmsBaseUrl}${imagePath}`);
    });

    it('leaves an already-absolute URL unchanged', () => {
      const absoluteUrl = 'https://cdn.example.com/course.jpg';

      expect(resolveImageUrl(absoluteUrl)).toBe(absoluteUrl);
      expect(resolveImageUrl('http://cdn.example.com/course.jpg')).toBe('http://cdn.example.com/course.jpg');
    });
  });

  describe('onImageLoadError', () => {
    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('shows the placeholder once and leaves an existing placeholder untouched', () => {
      const brokenImage = document.createElement('img');
      brokenImage.src = 'http://example.com/broken.jpg';
      const placeholderImageElement = document.createElement('img');
      placeholderImageElement.src = placeholderImage;
      const setSrc = jest.spyOn(HTMLImageElement.prototype, 'src', 'set');
      const brokenEvent = { currentTarget: brokenImage };

      onImageLoadError(brokenEvent);
      onImageLoadError(brokenEvent);
      onImageLoadError(brokenEvent);

      expect(setSrc).toHaveBeenCalledTimes(1);
      expect(brokenImage.src.endsWith(placeholderImage)).toBe(true);

      setSrc.mockClear();
      onImageLoadError({ currentTarget: placeholderImageElement });

      expect(setSrc).not.toHaveBeenCalled();
    });
  });
});
