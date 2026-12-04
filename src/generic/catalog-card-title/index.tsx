import type { PropsWithChildren } from 'react';

export interface CatalogCardTitleProps {
  org?: string;
}

/**
 * The title of a catalog card, including the org
 */
const CatalogCardTitle = ({
  org,
  children,
}: PropsWithChildren<CatalogCardTitleProps>) => (
  <>
    {org && <div className="micro font-weight-normal text-gray-700">{org}</div>}
    {children}
  </>
);

export default CatalogCardTitle;
