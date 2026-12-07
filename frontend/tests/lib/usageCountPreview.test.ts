/**
 * @vitest-environment-options {"url": "https://claude-zweig.conocto.pages.dev/"}
 */
// Vorschauen je Branch liegen bei Cloudflare unter *.pages.dev: dort wird nie gezählt.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const beacon = vi.fn((url: string) => url.length > 0);

describe('Zählen in Vorschauen', () => {
  beforeEach(() => {
    vi.stubEnv('PROD', true);
    vi.stubEnv('VITE_USAGE_COUNT', '1');
    beacon.mockClear();
    Object.defineProperty(navigator, 'sendBeacon', { value: beacon, configurable: true });
    Object.defineProperty(navigator, 'doNotTrack', { value: null, configurable: true });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('zählt nicht auf *.pages.dev', async () => {
    vi.resetModules();
    const { countEvent, countPageview } = await import('../../src/lib/usage/count');
    countPageview();
    countEvent('datei-geoeffnet');
    expect(beacon).not.toHaveBeenCalled();
  });
});
