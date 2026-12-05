import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { oeffneDemo } from './hilfen.ts';

// Eigene Beton-Vorschläge des Kerns (Entscheidung neu-kern-vorschlaege-anzeigen). Die Datei hat
// `bauonto export-doc` aus dem Demo-Projekt erzeugt; bei den Deckenplatten ist von Hand eine
// Abweichung eingebaut (C25/30 statt C20/25 im LV). Alles erfunden.
const KERN_DATEI = fileURLToPath(new URL('./daten/demo-beton.kern.json', import.meta.url));

test('Kern-Vorschläge: kurze Karte, Fundkriterium, „weicht ab“ amber', async ({ page }) => {
  await oeffneDemo(page);
  await page.getByRole('button', { name: 'Lesen', exact: true }).tap();
  await page
    .getByRole('button', { name: /Grundriss EG\.pdf/ })
    .first()
    .tap();
  await page
    .getByText(/^Baubeschreibung/)
    .last()
    .tap();
  await page.getByLabel('Dokument auswählen').setInputFiles(KERN_DATEI);
  await expect(page.getByRole('status', { name: 'Prüfung aus Conocto:core' })).toContainText(
    '2 eigene Vorschläge',
  );

  const karte = page.getByRole('dialog', { name: 'Vorschlag verknüpfen' });
  await page.locator('[data-suggest$="001.004.0030:beton"]').first().tap();
  await expect(karte).toContainText('Beton gleich, PDF nennt weniger');
  await expect(karte).toContainText('001.004.0030');
  await expect(karte.locator('.outline-dashed', { hasText: 'C35/45' }).first()).toBeVisible();

  await page.locator('[data-suggest$="001.004.0020:beton"]').first().tap();
  await expect(karte).toContainText('Beton weicht ab');
  await expect(karte).toContainText('Festigkeitsklasse: PDF C20/25 · LV C25/30');

  await karte.getByRole('button', { name: 'Nein' }).tap();
  await expect(page.locator('[data-suggest$="001.004.0020:beton"]')).toHaveCount(0);
});
