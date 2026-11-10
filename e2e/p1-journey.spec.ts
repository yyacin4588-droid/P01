import { expect, test } from '@playwright/test';
import { signIn, uniqueCode } from './support/auth';

test.describe('P1 project journey', () => {
  test('creates the hierarchy, edits settings and archives the project', async ({ page }) => {
    await signIn(page);

    const suffix = uniqueCode('E2E');
    const projectName = `E2E Project ${suffix}`;
    const renamedProject = `${projectName} renamed`;

    await page.getByRole('button', { name: 'مشروع جديد' }).first().click();
    const createDialog = page.getByRole('dialog');
    await expect(createDialog.getByRole('heading', { name: 'مشروع جديد' })).toBeVisible();
    await page.locator('#project-code').fill(suffix);
    await page.locator('#project-name').fill(projectName);
    await page.locator('#project-client').fill('E2E Client');
    await createDialog.getByRole('button', { name: 'إنشاء' }).click();
    await expect(createDialog).toBeHidden();

    const projectLink = page.getByRole('link', { name: projectName });
    await expect(projectLink).toBeVisible();
    await projectLink.click();
    await expect(page.getByRole('heading', { level: 1, name: projectName })).toBeVisible();

    const projectBase = new URL(page.url()).pathname.replace(/\/dashboard$/, '');
    await page.goto(`${projectBase}/structure`);
    await expect(page.getByRole('heading', { level: 1, name: 'هيكل المشروع' })).toBeVisible();

    // Building
    await page.getByRole('button', { name: 'إضافة مبنى' }).first().click();
    const buildingDialog = page.getByRole('dialog');
    await page.locator('#building-code').fill('BLD-E2E');
    await page.locator('#building-name').fill('E2E Building');
    await page.locator('#building-description').fill('Created by the P1 journey test');
    await page.locator('#building-floor-count').fill('2');
    await buildingDialog.getByRole('button', { name: 'حفظ' }).click();
    await expect(buildingDialog).toBeHidden();
    await expect(page.getByText('E2E Building')).toBeVisible();

    // Floor
    await page.getByRole('button', { name: 'إضافة طابق' }).click();
    const floorDialog = page.getByRole('dialog');
    await page.locator('#floor-code').fill('ETG-E2E');
    await page.locator('#floor-name').fill('E2E Ground floor');
    await page.locator('#floor-level').fill('0');
    await page.locator('#floor-elevation').fill('0');
    await page.locator('#floor-area').fill('320');
    await floorDialog.getByRole('button', { name: 'حفظ' }).click();
    await expect(floorDialog).toBeHidden();
    await expect(page.getByText('E2E Ground floor')).toBeVisible();

    // Zone
    await page.getByRole('button', { name: 'إضافة منطقة' }).click();
    const zoneDialog = page.getByRole('dialog');
    await page.locator('#zone-code').fill('Z-E2E');
    await page.locator('#zone-name').fill('E2E Lobby');
    await page.locator('#zone-usage').fill('Reception');
    await page.locator('#zone-area').fill('80');
    await zoneDialog.getByRole('button', { name: 'حفظ' }).click();
    await expect(zoneDialog).toBeHidden();
    await expect(page.getByText('Z-E2E · E2E Lobby')).toBeVisible();

    // Room linked to the zone
    await page.getByRole('button', { name: 'إضافة محل' }).click();
    const roomDialog = page.getByRole('dialog');
    await page.locator('#room-code').fill('R-E2E');
    await page.locator('#room-name').fill('E2E Reception');
    await roomDialog.getByRole('combobox').click();
    await page.getByRole('option', { name: /E2E Lobby/ }).click();
    await page.locator('#room-usage').fill('Reception');
    await page.locator('#room-area').fill('40');
    await roomDialog.getByRole('button', { name: 'حفظ' }).click();
    await expect(roomDialog).toBeHidden();
    await expect(page.getByText('E2E Reception')).toBeVisible();

    // Work lot
    await page.getByRole('button', { name: 'إضافة حزمة أعمال' }).first().click();
    const lotDialog = page.getByRole('dialog');
    await page.locator('#lot-code').fill('LOT-E2E');
    await page.locator('#lot-name').fill('E2E Gros œuvre');
    await page.locator('#lot-category').fill('Génie civil');
    await page.locator('#lot-description').fill('Structural package');
    await page.locator('#lot-budget').fill('350000');
    await page.locator('#lot-currency').fill('MAD');
    await lotDialog.getByRole('button', { name: 'حفظ' }).click();
    await expect(lotDialog).toBeHidden();
    await expect(page.getByText('E2E Gros œuvre')).toBeVisible();

    // Edit the lot budget
    await page.getByRole('button', { name: 'تعديل حزمة الأعمال — E2E Gros œuvre' }).click();
    const editLotDialog = page.getByRole('dialog');
    await page.locator('#lot-budget').fill('360000');
    await editLotDialog.getByRole('button', { name: 'حفظ' }).click();
    await expect(editLotDialog).toBeHidden();
    await expect(page.getByText(/360,000/)).toBeVisible();

    // Rename the project from its settings
    await page.goto(`${projectBase}/settings`);
    await expect(page.getByRole('heading', { level: 1, name: 'إعدادات المشروع' })).toBeVisible();
    await page.getByRole('button', { name: 'تعديل', exact: true }).click();
    const editProjectDialog = page.getByRole('dialog');
    await page.locator('#project-name').fill(renamedProject);
    await editProjectDialog.getByRole('button', { name: 'حفظ' }).click();
    await expect(editProjectDialog).toBeHidden();
    await expect(page.getByRole('definition').filter({ hasText: renamedProject })).toBeVisible();

    // Archive the project and confirm it leaves the directory
    await page.getByRole('button', { name: 'أرشفة المشروع' }).click();
    const archiveDialog = page.getByRole('dialog');
    await expect(archiveDialog.getByRole('heading', { name: 'أرشفة المشروع' })).toBeVisible();
    await archiveDialog.getByRole('button', { name: 'أرشفة المشروع' }).click();
    await expect(page).toHaveURL(/\/projects$/);
    await expect(page.getByRole('heading', { level: 1, name: 'المشاريع' })).toBeVisible();
    await expect(page.getByRole('table')).toBeVisible();
    await expect(page.getByRole('link', { name: renamedProject })).toHaveCount(0);
  });
});
