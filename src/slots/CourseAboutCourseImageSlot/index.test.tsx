import { fireEvent, render, screen } from '@testing-library/react';
import { IntlProvider } from '@openedx/frontend-base';

import placeholderImage from '@src/assets/images/placeholder-image.svg';

import CourseAboutCourseImageSlot from '.';

describe('CourseAboutCourseImageSlot', () => {
  it('uses the placeholder when the image fails to load', () => {
    render(
      <IntlProvider locale="en">
        <CourseAboutCourseImageSlot imgSrc="http://example.com/broken.jpg" altText="Course image" />
      </IntlProvider>,
    );

    fireEvent.error(screen.getByAltText('Course image'));

    expect(screen.getByAltText('Course image')).toHaveAttribute('src', placeholderImage);
  });
});
