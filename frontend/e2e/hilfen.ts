import { expect, type Page } from '@playwright/test';

const tourAngebot = (page: Page) => page.getByRole('dialog').filter({ hasText: 'Tour starten' });

/**
 * Demo-Projekt öffnen (Entscheidung 0092) und die Tour ablehnen. Sie bietet sich bis zu zweimal
 * an: zum LV und, sobald die PDFs geladen sind, zu den Unterlagen. Erst wenn die PDFs da sind
 * und eine Sekunde lang kein Angebot mehr kommt, ist die Seite frei.
 */
export async function oeffneDemo(page: Page): Promise<void> {
  await page.goto('/doc/?demo=projekt');
  await expect(page.getByText('Baubeschreibung Verwaltungsgebäude.pdf').first()).toBeVisible({
    // Der CI-Rechner lädt die Demo-PDFs deutlich langsamer als ein Laptop.
    timeout: 20_000,
  });
  await expect(async () => {
    if ((await tourAngebot(page).count()) > 0) {
      await tourAngebot(page).getByRole('button', { name: 'Später' }).tap();
    }
    await page.waitForTimeout(1000);
    expect(await tourAngebot(page).count()).toBe(0);
  }).toPass({ timeout: 15_000 });
}
