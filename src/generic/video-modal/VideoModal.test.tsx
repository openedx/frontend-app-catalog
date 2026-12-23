import { cleanup, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from '@openedx/frontend-base';

import { DEFAULT_VIDEO_MODAL_SIZE } from '@src/constants';
import { VideoModal as ActualVideoModal } from '.';

import messages from './messages';

const VideoModal = (props: React.ComponentProps<typeof ActualVideoModal>) => (
  <IntlProvider locale="en"><ActualVideoModal {...props} /></IntlProvider>
);

const videoModalProps = {
  children: <div data-testid="test-content">Test</div>,
  isOpen: true,
  close: jest.fn(),
  size: 'md' as const,
};

describe('<VideoModal />', () => {
  afterEach(() => {
    cleanup();
    jest.clearAllMocks();
  });

  it('renders modal with correct title and content when open', () => {
    const { getByLabelText, getByTestId } = render(<VideoModal {...videoModalProps} />);

    expect(getByLabelText(messages.videoModalTitle.defaultMessage)).toBeInTheDocument();
    expect(getByTestId('test-content')).toBeInTheDocument();
  });

  it('does not render modal when isOpen is false', () => {
    const { queryByLabelText } = render(<VideoModal {...videoModalProps} isOpen={false} />);

    expect(queryByLabelText(messages.videoModalTitle.defaultMessage)).not.toBeInTheDocument();
  });

  it('calls close function when esc is pressed', async () => {
    render(<VideoModal {...videoModalProps} />);

    await userEvent.keyboard('{Escape}');
    expect(videoModalProps.close).toHaveBeenCalledTimes(1);
  });

  it('uses the localized label for the visible Close button after the embedded player', async () => {
    const user = userEvent.setup();
    const { getByRole, getByTitle } = render(
      <IntlProvider locale="en" messages={{ 'catalog.video-modal.close': 'Dismiss player' }}>
        <ActualVideoModal {...videoModalProps}>
          <iframe title="Player" />
        </ActualVideoModal>
      </IntlProvider>,
    );

    const player = getByTitle('Player');
    const closeButton = getByRole('button', { name: 'Dismiss player' });
    expect(closeButton).toBeVisible();
    expect(player.compareDocumentPosition(closeButton)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

    await user.click(closeButton);
    expect(videoModalProps.close).toHaveBeenCalledTimes(1);
  });

  it('can be dismissed by tabbing forward from the content and pressing Enter', async () => {
    const user = userEvent.setup();
    const { getByRole } = render(
      <VideoModal {...videoModalProps}>
        <button type="button">Player control</button>
      </VideoModal>,
    );

    await user.click(getByRole('button', { name: 'Player control' }));
    await user.tab();
    expect(getByRole('button', { name: 'Close video' })).toHaveFocus();

    await user.keyboard('{Enter}');
    expect(videoModalProps.close).toHaveBeenCalledTimes(1);
  });

  it('renders modal with correct size', () => {
    const { getByRole } = render(<VideoModal {...videoModalProps} />);
    const modal = getByRole('dialog');

    expect(modal).toHaveClass('pgn__modal-md');
  });

  it('renders modal with default size when not specified', () => {
    const { getByRole } = render(<VideoModal {...videoModalProps} size={undefined} />);
    const modal = getByRole('dialog');

    expect(modal).toHaveClass(`pgn__modal-${DEFAULT_VIDEO_MODAL_SIZE}`);
  });
});
