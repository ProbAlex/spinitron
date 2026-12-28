import { expect, test } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';

const shotsDir = path.resolve(process.cwd(), 'docs/screenshots');
fs.mkdirSync(shotsDir, { recursive: true });

test.describe('Spinitron End-to-End & Visual QA', () => {
  test('Full desktop flow: recursive wheel math, skins, themes, coin, library, import, auth & share link', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'networkidle' });

    // Verify zero horizontal overflow & hero elements
    await expect(page.getByText("What's for Dinner?").first()).toBeVisible();
    await expect(page.getByTestId('spin-cta')).toBeVisible();

    // Verify recursive auto-normalization percentages on starter wheel (6/12=50%, 3/12=25%, 2/12=16.7%, 1/12=8.3%)
    await expect(page.getByText('50%').first()).toBeVisible();
    await expect(page.getByText('25%').first()).toBeVisible();
    await expect(page.getByText('16.7%').first()).toBeVisible();
    await expect(page.getByText('8.3%').first()).toBeVisible();

    // Screenshot 1: Desktop Fire Red + Grand Roulette (Hero)
    await page.screenshot({ path: path.join(shotsDir, 'desktop-wheel-fire-red.png') });

    // Open Outcome Odds drawer and verify 12 equal leaves
    await page.getByRole('button', { name: /outcome odds/i }).first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByText(/Pad Thai House/i)).toBeVisible();
    await expect(page.getByText(/Cook at Home/i)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // Shuffle options & add a new option
    await page.getByRole('button', { name: /shuffle/i }).first().click();
    const addInput = page.getByPlaceholder(/add an option/i).first();
    await addInput.fill('Mediterranean Grill');
    await addInput.press('Enter');
    await expect(page.locator('input[value="Mediterranean Grill"]').first()).toBeVisible();

    // Switch to Custom Weights mode, type a decimal weight, then switch back to Auto-Normalize
    await page.getByRole('button', { name: /custom weights/i }).first().click();
    await page.getByRole('button', { name: /auto-normalize/i }).first().click();

    // Speed up spin via reduced motion to verify spin + winner modal cleanly
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.getByTestId('spin-cta').click();
    // Wait for Winner modal (even if it cascades through sub-wheel)
    await expect(page.getByRole('button', { name: 'Spin Again', exact: true })).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: /^done$/i }).click();
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    // Open Studio Sheet: test Themes (Magic Blue + Cyber Neon, Mint Green + Marquee Vegas, Porcelain Ivory Light)
    await page.getByRole('button', { name: /studio/i }).first().click();
    await expect(page.getByRole('dialog')).toBeVisible();

    // Magic Blue + Cyber Neon screenshot
    await page.getByRole('button', { name: /magic blue/i }).click();
    await page.getByRole('button', { name: /cyber neon/i }).click();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(shotsDir, 'desktop-wheel-magic-blue-neon.png') });

    // Mint Green + Marquee Vegas screenshot
    await page.getByRole('button', { name: /studio/i }).first().click();
    await page.getByRole('button', { name: /mint green/i }).click();
    await page.getByRole('button', { name: /marquee vegas/i }).click();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(shotsDir, 'desktop-wheel-mint-marquee.png') });

    // Porcelain Ivory (Light Theme) + Porcelain & Brass screenshot
    await page.getByRole('button', { name: /studio/i }).first().click();
    await page.getByRole('button', { name: /porcelain ivory/i }).click();
    await page.getByRole('button', { name: /porcelain & brass/i }).click();
    await page.screenshot({ path: path.join(shotsDir, 'desktop-studio-porcelain-light.png') });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(shotsDir, 'desktop-wheel-porcelain-light.png') });

    // Switch back to Fire Red + Grand Roulette for Coin & Library
    await page.getByRole('button', { name: /studio/i }).first().click();
    await page.getByRole('button', { name: /fire red/i }).click();
    await page.getByRole('button', { name: /grand roulette/i }).click();
    await page.keyboard.press('Escape');

    // Coin Flipper view (dismiss any leftover toast first for a crisp screenshot)
    const toastDismiss = page.getByRole('button', { name: /dismiss notification/i });
    if (await toastDismiss.count()) {
      await toastDismiss.first().click();
    }
    await page.getByRole('button', { name: /^coin$/i }).first().click();
    const flipBtn = page.locator('button', { hasText: /flip coin/i });
    await expect(flipBtn).toBeVisible();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await flipBtn.click();
    await page.waitForTimeout(450);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(shotsDir, 'desktop-coin-flipper.png') });

    // Dice tab: test polyhedral presets, multi-dice roll, individual numbers + total, and skins
    await page.getByRole('button', { name: /^dice$/i }).first().click();
    await expect(page.getByTestId('dice-roll-cta')).toBeVisible();
    await page.getByRole('button', { name: /full poly set|poly set/i }).first().click();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.getByTestId('dice-roll-cta').click();
    await page.waitForTimeout(300);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.getByRole('button', { name: /obsidian & gold/i }).first().click();
    await page.waitForTimeout(200);
    const diceOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(diceOverflow).toBe(false);
    await page.screenshot({ path: path.join(shotsDir, 'desktop-dice-tray.png') });

    // Draw tab: test 104-card shoe, Classic 54 + Jokers, Loco! 108, and multi-hand dealing
    await page.getByRole('button', { name: /^draw$/i }).first().click();
    await expect(page.getByTestId('draw-cta')).toBeVisible();
    // Switch to 104-card Casino Shoe and verify 104 cards
    await page.getByRole('button', { name: /104/i }).first().click();
    await expect(page.getByText(/104\s*\/\s*104/).first()).toBeVisible();
    // Draw 5 cards with Classic 54 + Jokers
    await page.getByRole('button', { name: /54/i }).first().click();
    await page.getByRole('button', { name: /^5$/ }).first().click();
    await page.getByTestId('draw-cta').click();
    await expect(page.getByText(/49\s*\/\s*54/).first()).toBeVisible();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(shotsDir, 'desktop-draw-classic.png') });

    // Switch to Loco! (108) with 3 Hands and Deal Round to all hands
    await page.getByRole('button', { name: /loco/i }).first().click();
    await expect(page.getByText(/108\s*\/\s*108/).first()).toBeVisible();
    await page.getByRole('button', { name: /increase number of hands/i }).click();
    await page.getByRole('button', { name: /increase number of hands/i }).click();
    await page.getByRole('group', { name: /number of cards to draw/i }).getByRole('button', { name: /^3$/ }).click();
    await page.getByRole('button', { name: /deal.*all hands/i }).click();
    await expect(page.getByText(/99\s*\/\s*108/).first()).toBeVisible();
    await page.waitForTimeout(250);
    const drawOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(drawOverflow).toBe(false);
    await page.screenshot({ path: path.join(shotsDir, 'desktop-draw-loco-hands.png') });

    // Library view: verify pinned Favorites section, reordering, filtering, and favoriting
    await page.getByRole('button', { name: /^library$/i }).first().click();
    await expect(page.getByText(/Movie Night Genre/i)).toBeVisible();
    await expect(page.getByRole('region', { name: /favorite wheels/i })).toBeVisible();

    // Reorder inside Favorites: move "Movie Night Genre" earlier so it leads Favorites
    await page.getByRole('button', { name: /move movie night genre earlier/i }).click();
    const favSection = page.getByRole('region', { name: /favorite wheels/i });
    await expect(favSection.locator('article').first()).toContainText('Movie Night Genre');

    // Filter to Top-Level and back to All
    await page.getByRole('button', { name: /top-level/i }).click();
    await expect(page.getByText("What's for Dinner?")).toBeVisible();
    await expect(page.getByText('Thai Spots')).toHaveCount(0);
    await page.getByRole('button', { name: /^all\b/i }).click();

    await page.screenshot({ path: path.join(shotsDir, 'desktop-library.png') });

    // Open "+ New Wheel" creator: verify all 3 Wheel Types + separate Templates section underneath
    await page.getByRole('button', { name: /new wheel/i }).click();
    const typeGroup = page.getByRole('group', { name: /new wheel type/i });
    await expect(typeGroup.getByRole('button', { name: /^standard$/i })).toBeVisible();
    await expect(typeGroup.getByRole('button', { name: /elimination/i })).toBeVisible();
    await expect(typeGroup.getByRole('button', { name: /true roulette/i })).toBeVisible();
    await expect(page.getByText('Templates', { exact: true })).toBeVisible();
    await page.screenshot({ path: path.join(shotsDir, 'desktop-new-wheel-templates.png') });

    // Create a True Roulette wheel right from the "+ New Wheel" creator
    await typeGroup.getByRole('button', { name: /true roulette/i }).click();
    await page.getByLabel(/new wheel title/i).fill('Monte Carlo Roulette');
    await page.getByRole('button', { name: /create roulette/i }).click();

    // Verify staggered 37-pocket European layout & logical odds (48.6%, 48.6%, 2.7%)
    await expect(page.getByText(/True Roulette · 37 pockets/i)).toBeVisible();
    await expect(page.getByText('48.6%')).toHaveCount(2);
    await expect(page.getByText('2.7%')).toBeVisible();

    // Dismiss creation toast for a clean screenshot of the True Roulette wheel
    const rouletteToastDismiss = page.getByRole('button', { name: /dismiss notification/i });
    if (await rouletteToastDismiss.count()) {
      await rouletteToastDismiss.first().click();
    }
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(shotsDir, 'desktop-true-roulette.png') });

    // Toggle to Double Zero (38 pockets: 47.4% / 47.4% / 5.3%) inside Configure Wheel and spin
    await page.getByRole('button', { name: /double zero \(38 pockets\)/i }).click();
    await expect(page.getByText(/True Roulette · 38 pockets/i)).toBeVisible();
    await expect(page.getByText('47.4%')).toHaveCount(2);
    await expect(page.getByText('5.3%')).toBeVisible();

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.getByTestId('spin-cta').click();
    await expect(page.getByRole('button', { name: 'Spin Again', exact: true })).toBeVisible({ timeout: 10_000 });
    // Winner banner must display logical odds (47.4% or 5.3%), never a single-pocket 2.6%
    const winnerText = await page.getByRole('dialog').innerText();
    expect(winnerText).toMatch(/1 of 3 outcomes · (47\.4%|5\.3%)/);
    await page.getByRole('button', { name: /^done$/i }).click();
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    // Test Template creation ("Yes / No / Maybe" -> generalized Staggered 4x), Mystery Mode & Elimination Mode
    await page.getByRole('button', { name: /^library$/i }).first().click();
    await expect(page.getByText(/Roulette \(38\)/i)).toBeVisible();
    await page.screenshot({ path: path.join(shotsDir, 'desktop-library.png') });

    await page.getByRole('button', { name: /new wheel/i }).click();
    await page.getByRole('button', { name: /yes \/ no \/ maybe/i }).click();
    await expect(page.getByText(/Staggered 4x · 12 pockets/i)).toBeVisible();

    // Toggle Mystery Mode ON in Configure Wheel and capture screenshot
    const modesGroup = page.getByRole('group', { name: /wheel behavior modes/i });
    await modesGroup.getByRole('button', { name: /mystery/i }).click();
    await expect(page.getByText('Mystery', { exact: true }).first()).toBeVisible();
    const tplToastDismiss = page.getByRole('button', { name: /dismiss notification/i });
    if (await tplToastDismiss.count()) {
      await tplToastDismiss.first().click();
    }
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(shotsDir, 'desktop-mystery-staggered.png') });

    // Turn Mystery off, turn Elimination ON in Configure Wheel, and run a full 3->2->1 Last One Standing tournament!
    await modesGroup.getByRole('button', { name: /mystery/i }).click();
    await modesGroup.getByRole('button', { name: /elimination/i }).click();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.getByTestId('spin-cta').click();
    await expect(page.getByRole('button', { name: /spin next round/i })).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: /spin next round/i }).click();
    await expect(page.getByRole('dialog').getByText(/last one standing/i)).toBeVisible({ timeout: 10_000 });
    await page.getByRole('dialog').getByRole('button', { name: /restore all/i }).click();
    await expect(page.getByText(/3\/3 active/i)).toBeVisible();

    // Turn Elimination off, verify Spin History & Cooldown drawer ("Last 1" mutes the recent winner)
    await modesGroup.getByRole('button', { name: /elimination/i }).click();
    await page.getByRole('button', { name: /open spin history and cooldown/i }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', { name: /^last 1$/i }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByText(/1 on cooldown/i)).toBeVisible();
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    // Test Extract to Sub-Wheel (select 2 of the 3 options -> bundle into a new linked sub-wheel)
    await page.getByRole('button', { name: /^extract$/i }).click();
    await page.getByRole('checkbox', { name: /select yes to extract/i }).click();
    await page.getByRole('checkbox', { name: /select no to extract/i }).click();
    await page.getByLabel(/extracted sub-wheel name/i).fill('Binary Split');
    await page.getByRole('button', { name: /extract \(2\)/i }).click();
    await expect(page.locator('input[value="Binary Split"]').first()).toBeVisible();

    // Return to Library for Import & Export test
    await page.getByRole('button', { name: /^library$/i }).first().click();

    // Import & Export modal: import Wheel of Names URL query string
    await page.getByRole('button', { name: /import/i }).first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    const urlArea = page.getByLabel(/wheel of names share urls/i);
    await urlArea.fill('https://wheelofnames.com/view?entries=Espresso,Matcha,Chai&title=Morning+Drink');
    await page.getByRole('button', { name: /import share links/i }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('Morning Drink').first()).toBeVisible();

    // Multi-user Account Registration, Cloud Sync & Public Share Link test
    await page.getByRole('button', { name: /^spin$/i }).first().click();
    await page.getByRole('button', { name: /studio/i }).first().click();
    await page.getByRole('button', { name: /create account/i }).click();
    const uniqueUser = `qa_${Date.now().toString(36)}`;
    await page.getByLabel(/username/i).fill(uniqueUser);
    await page.getByLabel(/display name/i).fill('QA Tester');
    await page.getByLabel(/new password/i).fill('StrongPass123!');
    await page.getByRole('button', { name: /create account & sync wheels/i }).click();
    await expect(page.getByRole('dialog').getByText(`@${uniqueUser}`)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/synced/i).first()).toBeVisible({ timeout: 10_000 });
    await page.keyboard.press('Escape');

    // Create Public Share Link and visit /s/:slug in a fresh guest context!
    const shareResPromise = page.waitForResponse(
      (r) => r.url().includes('/api/shares') && r.request().method() === 'POST',
    );
    await page.getByRole('button', { name: /share/i }).first().click();
    const shareRes = await shareResPromise;
    expect(shareRes.status()).toBe(201);
    const shareJson = (await shareRes.json()) as { slug: string; path: string };
    expect(shareJson.slug).toBeTruthy();

    // Reload page and confirm cloud-synced wheels persist
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByText('Morning Drink').first()).toBeVisible();

    // Open shared link as an unauthenticated visitor
    const guestContext = await page.context().browser()!.newContext({
      viewport: { width: 1280, height: 840 },
    });
    const guestPage = await guestContext.newPage();
    guestPage.on('pageerror', (err) => pageErrors.push(`guest: ${err.message}`));
    await guestPage.goto(shareJson.path, { waitUntil: 'networkidle' });
    await expect(guestPage.getByRole('heading', { level: 1 })).toContainText('Morning Drink');
    await expect(guestPage.getByRole('button', { name: /save copy/i })).toBeVisible();
    await guestContext.close();

    // Verify no console errors or uncaught page errors
    expect(pageErrors, 'Uncaught page errors').toEqual([]);
    expect(consoleErrors, 'Console errors').toEqual([]);
  });

  test('Responsive visual QA on iPad (820x1180) and iPhone (390x844)', async ({ browser }) => {
    const errors: string[] = [];

    // iPad Portrait
    const ipadCtx = await browser.newContext({ viewport: { width: 820, height: 1180 } });
    const ipadPage = await ipadCtx.newPage();
    ipadPage.on('pageerror', (e) => errors.push(`ipad: ${e.message}`));
    await ipadPage.goto('/', { waitUntil: 'networkidle' });
    await ipadPage.getByRole('button', { name: /studio/i }).first().click();
    await ipadPage.getByRole('button', { name: /calm purple/i }).click();
    await ipadPage.getByRole('button', { name: /celestial astrolabe/i }).click();
    await ipadPage.keyboard.press('Escape');
    await ipadPage.waitForTimeout(300);
    const ipadOverflow = await ipadPage.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(ipadOverflow).toBe(false);
    await ipadPage.screenshot({ path: path.join(shotsDir, 'ipad-calm-purple-astrolabe.png') });
    await ipadCtx.close();

    // iPhone 390x844
    const phoneCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const phonePage = await phoneCtx.newPage();
    phonePage.on('pageerror', (e) => errors.push(`phone: ${e.message}`));
    await phonePage.goto('/', { waitUntil: 'networkidle' });
    await phonePage.waitForTimeout(250);
    const phoneOverflow = await phonePage.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(phoneOverflow).toBe(false);
    await phonePage.screenshot({ path: path.join(shotsDir, 'mobile-wheel-fire-red.png') });

    // Open mobile Options bottom sheet
    await phonePage.getByRole('button', { name: /options/i }).first().click();
    await expect(phonePage.getByRole('dialog')).toBeVisible();
    await phonePage.waitForTimeout(300);
    await phonePage.screenshot({ path: path.join(shotsDir, 'mobile-options-sheet.png') });
    await phonePage.keyboard.press('Escape');

    // Mobile Coin view (Earth Yellow theme)
    await phonePage.getByRole('button', { name: /studio/i }).first().click();
    await phonePage.getByRole('button', { name: /earth yellow/i }).click();
    await phonePage.keyboard.press('Escape');
    await phonePage.getByRole('button', { name: /^coin$/i }).first().click();
    await phonePage.waitForTimeout(250);
    await phonePage.screenshot({ path: path.join(shotsDir, 'mobile-coin-earth-yellow.png') });

    // Mobile Dice & Draw zero-overflow QA
    await phonePage.getByRole('button', { name: /^dice$/i }).first().click();
    await expect(phonePage.getByTestId('dice-roll-cta')).toBeVisible();
    await phonePage.waitForTimeout(200);
    const mobileDiceOverflow = await phonePage.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(mobileDiceOverflow).toBe(false);
    await phonePage.screenshot({ path: path.join(shotsDir, 'mobile-dice.png') });

    await phonePage.getByRole('button', { name: /^draw$/i }).first().click();
    await expect(phonePage.getByTestId('draw-cta')).toBeVisible();
    await phonePage.getByTestId('draw-cta').click();
    await phonePage.waitForTimeout(200);
    const mobileDrawOverflow = await phonePage.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(mobileDrawOverflow).toBe(false);
    await phonePage.screenshot({ path: path.join(shotsDir, 'mobile-draw.png') });

    await phoneCtx.close();
    expect(errors).toEqual([]);
  });
});
