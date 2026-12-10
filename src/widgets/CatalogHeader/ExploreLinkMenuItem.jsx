import { LinkMenuItem, useIntl } from '@openedx/frontend-base';

import { coursesRole } from '../../constants';
import messages from './messages';

export default function ExploreLinkMenuItem({ variant = 'hyperlink' }) {
  const { formatMessage } = useIntl();

  return (
    <LinkMenuItem
      label={formatMessage(messages.explore)}
      role={coursesRole}
      variant={variant}
    />
  );
}
