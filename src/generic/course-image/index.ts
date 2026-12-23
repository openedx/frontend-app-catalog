import { getSiteConfig } from '@openedx/frontend-base';

import placeholderImage from '@src/assets/images/placeholder-image.svg';

/** A missing path uses the placeholder instead of rendering an empty image frame. */
export const resolveImageUrl = (path?: string | null): string => {
  if (!path) {
    return placeholderImage;
  }

  if (/^https?:\/\//i.test(path)) {
    return path;
  }

  return `${getSiteConfig().lmsBaseUrl}${path}`;
};

/** Compare resolved `src` (absolute in the browser) so the placeholder is assigned once. */
export const onImageLoadError = ({ currentTarget }: { currentTarget: HTMLImageElement }) => {
  if (!currentTarget.src.endsWith(placeholderImage)) {
    currentTarget.src = placeholderImage;
  }
};
