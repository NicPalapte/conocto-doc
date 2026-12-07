import { expect, test, type Page } from '@playwright/test';

// Öffentliche Ausgabe (Entscheidung neu-oeffentlich-nur-lv), gebaut mit `VITE_NUR_LV=1`:
// Viewer in der Wurzel, Demo nur als LV, kein PDF, kein Bereich „Dokument“.

const tourAngebot = (page: Page) => page.getByRole('dialog').filter({ hasText: 'Tour starten' });

async function oeffneDemoLv(page: Page): Promise<void> {
  await page.goto('/?demo=projekt');
  await expect(tourAngebot(page)).toBeVisible({ timeout: 20_000 });
}

test('Demo öffnet in der Wurzel nur das LV, die Tour kennt keine PDFs', async ({ page }) => {
  await oeffneDemoLv(page);
  await expect(tourAngebot(page)).toContainText('Zwei kurze Kapitel');
  await tourAngebot(page).getByRole('button', { name: 'Später' }).tap();
  await expect(tourAngebot(page)).toHaveCount(0);

  await expect(page.getByText('Graph', { exact: true })).toBeVisible();
  await expect(page.getByText('.pdf')).toHaveCount(0);
});

test('Menüs bieten nur LVs an, PDF wird abgelehnt', async ({ page }) => {
  await oeffneDemoLv(page);
  await tourAngebot(page).getByRole('button', { name: 'Später' }).tap();

  await page.getByRole('button', { name: 'Ansicht' }).tap();
  const bereich = (name: string) => page.locator('button[aria-pressed]', { hasText: name });
  await expect(bereich('Tabelle')).toBeVisible();
  await expect(bereich('Dokument')).toHaveCount(0);
  await page.getByRole('button', { name: 'Ansicht' }).tap();

  await page.getByRole('button', { name: 'Über diese App' }).tap();
  await expect(page.getByText('LV hinzufügen…')).toBeVisible();
  await expect(page.getByText('Dokument hinzufügen…')).toHaveCount(0);

  const auswahl = page.getByLabel('Dokument auswählen');
  expect(await auswahl.getAttribute('accept')).not.toContain('pdf');
  await auswahl.setInputFiles({
    name: 'plan.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n'),
  });
  await expect(page.getByRole('status').filter({ hasText: 'plan.pdf' })).toContainText(
    'Erwartet wird eine GAEB-Datei',
  );
});
