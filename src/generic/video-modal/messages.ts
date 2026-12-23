import { defineMessages } from '@openedx/frontend-base';

const messages = defineMessages({
  videoModalTitle: {
    id: 'catalog.home-page.video-modal-title',
    defaultMessage: 'Video modal',
    description: 'Title text displayed inside the modal when the promo video is opened.',
  },
  closeVideo: {
    id: 'catalog.video-modal.close',
    defaultMessage: 'Close video',
    description: 'Button below the embedded player that closes the video modal.',
  },
  videoIframeTitle: {
    id: 'catalog.home-page.video-iframe-title',
    defaultMessage: 'YouTube video player',
    description: 'Title attribute for the embedded YouTube iframe video player.',
  },
});

export default messages;
