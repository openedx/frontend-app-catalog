import { Link } from 'react-router-dom';
import { FormattedMessage, resolveRouteByRole, useIntl } from '@openedx/frontend-base';
import {
  Card, Icon, Stack, breakpoints, useMediaQuery,
} from '@openedx/paragon';
import { FormatListBulleted } from '@openedx/paragon/icons';

import placeholderImage from '@src/assets/images/placeholder-image.svg';
import { pathwayDetailRole } from '@src/constants';

import CatalogCardBadge from '../catalog-card-badge';
import CatalogCardTitle from '../catalog-card-title';
import { getFullImageUrl, getStartDateDisplay } from '../course-card/utils';
import messages from './messages';
import type { PathwayCardProps } from './types';

export const PathwayCard = ({
  isLoading,
  pathwayId,
  name,
  org,
  itemCount,
  imageUrl,
  startDate,
  advertisedStart,
  categoryLabel,
  categoryBackgroundColor,
  categoryTextColor,
}: PathwayCardProps) => {
  const intl = useIntl();
  const isExtraSmall = useMediaQuery({ maxWidth: breakpoints.small.maxWidth });
  const startDateDisplay = (startDate || advertisedStart)
    ? getStartDateDisplay({
        start: startDate,
        advertisedStart,
      }, intl)
    : null;

  const pathwayDetailUrl = pathwayId
    ? resolveRouteByRole(pathwayDetailRole, { pathwayId })?.url
    : undefined;
  const categoryBadgeLabel = (categoryLabel || '').trim();

  return (
    <Card
      as={pathwayDetailUrl ? Link : 'div'}
      to={pathwayDetailUrl}
      // TODO: Temporary use of `d-flex` to fix alignment. Remove once the related Paragon issue
      // (https://github.com/openedx/paragon/issues/3792) is resolved.
      className={`d-flex ${isExtraSmall ? 'w-100' : ''}`}
      isClickable={!isLoading && Boolean(pathwayDetailUrl)}
      isLoading={isLoading}
      data-testid="pathway-card"
    >
      <Card.ImageCap
        src={imageUrl ? getFullImageUrl(imageUrl) : placeholderImage}
        fallbackSrc={placeholderImage}
        srcAlt={name}
        skeletonDuringImageLoad
      />
      {categoryBadgeLabel && (
        <CatalogCardBadge
          label={categoryBadgeLabel}
          backgroundColor={categoryBackgroundColor}
          textColor={categoryTextColor}
        />
      )}
      <Card.Header
        title={(
          <CatalogCardTitle org={org}>
            {name}
          </CatalogCardTitle>
        )}
        subtitle={itemCount !== undefined && (
          <Stack gap={1} direction="horizontal">
            <Icon size="sm" src={FormatListBulleted} />
            <FormattedMessage {...messages.courseCount} values={{ count: itemCount }} />
          </Stack>
        )}
        size="sm"
      />
      <Card.Section />
      <Card.Footer
        textElement={startDateDisplay && intl.formatMessage(messages.startDate, {
          startDate: startDateDisplay,
        })}
      />
    </Card>
  );
};
