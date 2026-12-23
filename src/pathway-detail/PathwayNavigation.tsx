import { Button, Container, Nav } from '@openedx/paragon';
import { useIntl } from '@openedx/frontend-base';

import type { IntlShape } from '@src/utils';

import { SECTION_NAV_ITEMS } from './sections';
import messages from './messages';
import type { PathwayDetailData } from './types';

// Localized month/day, or null if absent/invalid; UTC prevents date-only shifts.
const formatStart = (intl: IntlShape, start?: string): string | null => {
  const date = start ? new Date(start) : null;
  if (!date || Number.isNaN(date.getTime())) {
    return null;
  }
  return intl.formatDate(date, { timeZone: 'UTC', month: 'short', day: 'numeric' });
};

interface PathwayNavigationProps {
  pathway: PathwayDetailData;
  activeSection: string;
  isNavSticky: boolean;
  onSelectSection: (sectionId: string) => void;
}

export const PathwayNavigation = ({
  pathway,
  activeSection,
  isNavSticky,
  onSelectSection,
}: PathwayNavigationProps) => {
  const intl = useIntl();
  const startLabel = formatStart(intl, pathway.start);

  return (
    <div className="pathway-detail-nav bg-white sticky-top border-bottom border-light-300 mb-5">
      <Container size="xl">
        {isNavSticky && (
          <div className="pathway-detail-nav-summary d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3 pt-3 pb-2">
            <strong className="h4 mb-0">{pathway.name}</strong>
            <div className="d-flex flex-column align-items-center">
              <Button variant="primary" disabled>
                {intl.formatMessage(pathway.isEnrolled ? messages.viewPathwayBtn : messages.enrollNowBtn)}
              </Button>
              {startLabel && (
                <span className="small mt-1">
                  {intl.formatMessage(messages.startsOn, { date: startLabel })}
                </span>
              )}
            </div>
          </div>
        )}
        <Nav
          as="nav"
          variant="tabs"
          aria-label={intl.formatMessage(messages.sectionsNavLabel)}
          className="pathway-detail-nav-tabs d-flex flex-nowrap gap-4"
        >
          {SECTION_NAV_ITEMS.map(({ id, message }) => (
            <Nav.Link
              key={id}
              href={`#${id}`}
              // Controlled; otherwise react-bootstrap keeps its own activeKey after clicks.
              active={activeSection === id}
              className="text-nowrap"
              aria-current={activeSection === id ? 'location' : undefined}
              onClick={(event) => {
                // Modified clicks stay native; unmodified clicks are handled by the page.
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
                  return;
                }
                event.preventDefault();
                onSelectSection(id);
              }}
            >
              {intl.formatMessage(message)}
            </Nav.Link>
          ))}
        </Nav>
      </Container>
    </div>
  );
};
