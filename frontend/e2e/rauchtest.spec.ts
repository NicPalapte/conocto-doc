import { expect, test } from '@playwright/test';
import { oeffneDemo } from './hilfen.ts';

test('Demo öffnet, Tipp auf eine Position zeigt ihre Karte', async ({ page }) => {
  await oeffneDemo(page);
  await expect(page.getByText('Graph', { exact: true })).toBeVisible();
  await expect(page.getByText('Keine Auswahl')).toBeVisible();

  const suche = page.getByPlaceholder('Positionen, OZ, Langtext durchsuchen');
  await suche.tap();
  await suche.fill('Deckenplatte');
  await page.getByRole('group', { name: 'Treffer je Quelle' }).getByText('001.004.0020').tap();

  await expect(page.getByText('Keine Auswahl')).toBeHidden();
  await expect(page.getByText('Ortbeton Deckenplatte').first()).toBeVisible();
});
