import {
  Badge, Button, Container, Image, Layout, Stack,
} from '@openedx/paragon';
import { FormattedMessage } from '@openedx/frontend-base';

import { onImageLoadError, resolveImageUrl } from '@src/generic/course-image';

import messages from './messages';
import type { PathwayDetailData } from './types';

// Layout maps each breakpoint by child index, so all five entries are required.
const HERO_LAYOUT = {
  xs: [{ span: 12 }, { span: 12 }],
  sm: [{ span: 12 }, { span: 12 }],
  md: [{ span: 12 }, { span: 12 }],
  lg: [{ span: 6 }, { span: 6 }],
  xl: [{ span: 6 }, { span: 6 }],
};

interface PathwayHeroProps {
  pathway: PathwayDetailData;
  /** Hides the call to action while the sticky bar shows its own. */
  isNavSticky: boolean;
}

export const PathwayHero = ({ pathway, isNavSticky }: PathwayHeroProps) => (
  <header className="pathway-detail-hero bg-light-200 py-6">
    <Container size="xl">
      <Layout {...HERO_LAYOUT}>
        <Layout.Element className="d-flex flex-column gap-2">
          <h1 className="h2 mb-0">{pathway.name}</h1>
          <Stack direction="horizontal" gap={3}>
            <Badge variant="light"><FormattedMessage {...messages.pathwayBadge} /></Badge>
            <div className="text-muted">{pathway.organization}</div>
          </Stack>
          <p className="mt-3">{pathway.description}</p>
          <div
            className={`pathway-detail-hero-actions mt-1 d-flex flex-column align-items-start ${isNavSticky ? 'invisible' : ''}`}
            aria-hidden={isNavSticky || undefined}
          >
            <Button variant="primary" disabled>
              <FormattedMessage {...(pathway.isEnrolled ? messages.viewPathwayBtn : messages.enrollNowBtn)} />
            </Button>
          </div>
        </Layout.Element>
        {/* Below lg image leads; at lg text column leads first. */}
        <Layout.Element className="order-first order-lg-last mb-lg-0">
          <Image
            fluid
            className="pathway-detail-hero-image d-block mx-auto"
            src={resolveImageUrl(pathway.imageUrl)}
            alt={pathway.name}
            onError={onImageLoadError}
          />
        </Layout.Element>
      </Layout>
    </Container>
  </header>
);
