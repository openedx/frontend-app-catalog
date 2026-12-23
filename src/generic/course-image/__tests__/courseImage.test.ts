import { getSiteConfig } from '@openedx/frontend-base';

import placeholderImage from '@src/assets/images/placeholder-image.svg';

import { onImageLoadError, resolveImageUrl } from '..';

describe('course-image', () => {
  describe('resolveImageUrl', () => {
    it.each([
      [undefined, placeholderImage],
      [null, placeholderImage],
      ['', placeholderImage],
      ['/asset/course.jpg', `${getSiteConfig().lmsBaseUrl}/asset/course.jpg`],
      ['https://cdn.example.com/course.jpg', 'https://cdn.example.com/course.jpg'],
      ['http://cdn.example.com/course.jpg', 'http://cdn.example.com/course.jpg'],
    ])('resolves %p to the expected URL', (path, expected) => {
      expect(resolveImageUrl(path)).toBe(expected);
    });
  });

  describe('onImageLoadError', () => {
    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('shows the placeholder once and leaves an existing placeholder untouched', () => {
      const brokenImage = document.createElement('img');
      brokenImage.src = 'http://example.com/broken.jpg';
      const existingPlaceholder = document.createElement('img');
      existingPlaceholder.src = placeholderImage;
      const setSrc = jest.spyOn(HTMLImageElement.prototype, 'src', 'set');

      onImageLoadError({ currentTarget: brokenImage });
      onImageLoadError({ currentTarget: brokenImage });
      onImageLoadError({ currentTarget: brokenImage });
      onImageLoadError({ currentTarget: existingPlaceholder });

      expect(setSrc).toHaveBeenCalledTimes(1);
      expect(brokenImage.src.endsWith(placeholderImage)).toBe(true);
    });
  });
});
