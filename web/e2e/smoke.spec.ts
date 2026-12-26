/**
 * Is the published site usable? Runs without signing in, against any address in E2E_BASE_URL.
 * E2E_EXPECT_ENTRY names the script a deployment must serve, so an older cached release fails.
 */
import { expect, test as base } from '@playwright/test';
import { watch } from './support/fixtures.ts';
import type { Problems } from './support/fixtures.ts';
import type { ConnectionDetail, ConnectionIndex, CourseManifest, CourseUnit } from '../lib/course/types';

const test = base.extend<{ problems: Problems }>({
  problems: [
    async ({ context, baseURL }, provide) => {
      const problems: Problems = [];
      const site = new URL(baseURL!).origin;
      await context.route((url) => url.protocol.startsWith('http') && url.origin !== site, (route) => {
        problems.push(`The page asked for ${route.request().url()} before sign-in`);
        return route.abort();
      });
      context.on('page', (page) => watch(page, problems));
      context.on('requestfailed', (request) => {
        const reason = request.failure()?.errorText;
        if (reason !== 'net::ERR_ABORTED') problems.push(`${reason} for ${request.url()}`);
      });
      await provide(problems);
      expect(problems, 'Nothing failed while the page loaded').toEqual([]);
    },
    { auto: true },
  ],
});

test('the course is open without signing in, and offers it', async ({ page }) => {
  await page.goto('./', { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeEnabled();
  const entry = await page.locator('script[type="module"][src]').first().getAttribute('src');
  if (process.env.E2E_EXPECT_ENTRY)
    expect(entry, 'The address still serves another release').toContain(process.env.E2E_EXPECT_ENTRY);
});

test('a link to a lesson opens the lesson for anybody', async ({ page, request }) => {
  const { units } = (await (await request.get('content/course/manifest.json')).json()) as CourseManifest;
  await page.goto(`./#/unit/${units[0].id}`, { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { level: 1, name: units[0].title })).toBeVisible();
  // The memory map: a picture, its words and the way on.
  const map = page.getByRole('region', { name: 'Memory map' });
  await expect(map.getByRole('img')).toBeVisible();
  await expect(map.getByRole('heading', { level: 2 })).toBeVisible();
  await expect(map.getByRole('button', { name: /^(Next$|Key ideas)/ })).toBeEnabled();
});

test('the course outline and its lessons are published', async ({ request }) => {
  const read = async <T>(name: string) => {
    const response = await request.get(`content/course/${name}`);
    expect(response.status(), name).toBe(200);
    return (await response.json()) as T;
  };
  const manifest = await read<CourseManifest>('manifest.json');
  expect(manifest.units).toHaveLength(manifest.counts.units);
  const { id } = manifest.units[0];
  const unit = await read<CourseUnit>(`${manifest.releaseId}/units/${id}.json`);
  expect(unit).toMatchObject({ id, releaseId: manifest.releaseId });
  expect(unit.teaching?.prediction.options.length).toBeGreaterThan(1);
  const { cases } = await read<ConnectionIndex>(`${manifest.releaseId}/connections-index.json`);
  const shared = await read<ConnectionDetail>(`${manifest.releaseId}/connections/${cases[0].id}.json`);
  expect(shared).toMatchObject({ id: cases[0].id, releaseId: manifest.releaseId });
});

test('sign-in points at the real project, not at an emulator', async ({ request }) => {
  const response = await request.get('firebase-config.json');
  expect(response.status()).toBe(200);
  const config = (await response.json()) as {
    enabled: boolean;
    emulators: boolean;
    ownerUid: string;
    firebase: { projectId: string };
  };
  expect(config).toMatchObject({ enabled: true, emulators: false });
  expect(config.ownerUid).not.toBe('');
  expect(config.firebase.projectId).not.toMatch(/^demo-/);
});

test('the earlier lessons page loads', async ({ page }) => {
  await page.goto('pilot/', { waitUntil: 'networkidle' });
  await expect(page.getByRole('button', { name: 'Explore identity' })).toBeVisible();
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeEnabled();
});
