import { screenPath } from '../../lib/navigation';

/** Opens the Material Issue screen for one batch (see the routes in App.tsx). */
export const openMaterialIssueScreen = (batchId: string) => {
  window.history.pushState(null, '', screenPath('material-issue', batchId));
  // pushState is silent: this tells the router the URL changed, without needing a hook in the caller
  window.dispatchEvent(new PopStateEvent('popstate'));
};
