import { describe, it, expect, beforeEach } from 'vitest';
import { redirectLegacyHashUrl, screenPath } from '../lib/navigation';
import { openMaterialIssueScreen } from '../features/batches/materialIssueRoute';

const at = (url: string) => window.history.replaceState(null, '', url);
const current = () => window.location.pathname + window.location.hash;

describe('Clean URLs', () => {
  beforeEach(() => at('/'));

  it('builds a path for a screen and for a record', () => {
    expect(screenPath('dashboard')).toBe('/dashboard');
    expect(screenPath('material-issue', 'batch-1')).toBe('/material-issue/batch-1');
  });

  it('rewrites old # links to the new address', () => {
    for (const [from, to] of [
      ['/#dashboard', '/dashboard'],
      ['/#material-issue/batch-1', '/material-issue/batch-1']
    ]) {
      at(from);
      redirectLegacyHashUrl();
      expect(current()).toBe(to);
    }
  });

  it('leaves a # on a clean URL alone', () => {
    at('/batches#notes');
    redirectLegacyHashUrl();
    expect(current()).toBe('/batches#notes');
  });

  it('opens the Material Issue screen and tells the router', () => {
    let notified = 0;
    const listener = () => notified++;
    window.addEventListener('popstate', listener);
    openMaterialIssueScreen('batch-1');
    window.removeEventListener('popstate', listener);
    expect(current()).toBe('/material-issue/batch-1');
    expect(notified).toBe(1);
  });
});
