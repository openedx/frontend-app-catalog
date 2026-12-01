import classNames from 'classnames';
import { Badge } from '@openedx/paragon';

export interface CatalogCardBadgeProps {
  label: string;
  className?: string;
  backgroundColor?: string;
  textColor?: string;
}

/**
 * The label that overlays a catalog card image. Courses use the shared theme
 * colours, while pathways get their colours from the backend category.
 */
const CatalogCardBadge = ({
  label,
  className,
  backgroundColor,
  textColor,
}: CatalogCardBadgeProps) => (
  <Badge
    className={classNames(
      'catalog-card-badge position-absolute py-1 px-2 font-weight-normal',
      className,
    )}
    style={backgroundColor && textColor ? {
      backgroundColor,
      color: textColor,
    } : undefined}
  >
    {label}
  </Badge>
);

export default CatalogCardBadge;
