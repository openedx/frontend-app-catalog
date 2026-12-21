import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  IntlProvider, WidgetOperationTypes, getSiteConfig, setSiteConfig,
} from '@openedx/frontend-base';

import { mockCourseAboutResponse } from '@src/__mocks__';
import { appId } from '@src/constants';
import sidebarSocialMessages from '@src/course-about/course-sidebar/sidebar-social/messages';
import type { ShareTarget } from '@src/generic/share-links';

import CourseAboutSidebarSlot, { type CourseAboutSidebarSlotProps } from '.';

const SLOT_ID = 'org.openedx.frontend.slot.catalog.courseAboutSidebar.v1';
const realSiteConfig = getSiteConfig();
const received: CourseAboutSidebarSlotProps[] = [];

const Probe = (props: CourseAboutSidebarSlotProps) => {
  received.push(props);
  return <span data-testid="probe" />;
};

/** Registers a probe widget where the slot's default content would render. */
const installProbeWidget = () => {
  const [firstApp] = realSiteConfig.apps ?? [];

  setSiteConfig({
    ...realSiteConfig,
    apps: [{
      ...firstApp,
      appId,
      slots: [{
        slotId: SLOT_ID,
        id: 'probe',
        op: WidgetOperationTypes.REPLACE,
        relatedId: 'defaultContent',
        component: Probe,
      }],
    }],
  });
};

const renderSlot = (shareTarget?: ShareTarget) => render(
  <IntlProvider locale="en">
    <MemoryRouter>
      <CourseAboutSidebarSlot
        courseAboutData={mockCourseAboutResponse}
        shareTarget={shareTarget}
      />
    </MemoryRouter>
  </IntlProvider>,
);

const linkFor = (label: string) => screen.getByRole('link', { name: label });

describe('CourseAboutSidebarSlot', () => {
  afterEach(() => {
    received.length = 0;
    setSiteConfig(realSiteConfig);
  });

  it('forwards the share policy to a widget and defaults it to the current page', () => {
    installProbeWidget();
    const shareTarget: ShareTarget = { kind: 'url', href: 'https://example.com/courses/1/about' };

    const { unmount } = renderSlot(shareTarget);
    expect(screen.getByTestId('probe')).toBeInTheDocument();
    expect(received[received.length - 1]?.shareTarget).toEqual(shareTarget);
    unmount();

    renderSlot();
    expect(received[received.length - 1]?.shareTarget).toEqual({ kind: 'current-page' });
  });

  it('hides the default controls for a hidden policy and uses an explicit target otherwise', () => {
    const facebookLabel = sidebarSocialMessages.socialSharingFacebook.defaultMessage;

    const { unmount } = renderSlot({ kind: 'hidden' });
    expect(screen.queryByRole('link', { name: facebookLabel })).not.toBeInTheDocument();
    unmount();

    const href = 'https://example.com/courses/1/about';
    renderSlot({ kind: 'url', href });
    expect(new URL(linkFor(facebookLabel).getAttribute('href') ?? '').searchParams.get('u')).toBe(href);
  });
});
