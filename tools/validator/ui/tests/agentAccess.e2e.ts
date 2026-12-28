import { expect, test } from '@playwright/test';

test('agents find the tool and its guide', async ({ request }) => {
  const list = await request.get('/llms.txt');
  expect(await list.text()).toContain('/agents/validator.md');
  const guide = await request.get('/agents/validator.md');
  expect(guide.status()).toBe(200);
  expect(await guide.text()).toMatch(/^# Validator\n/);
});
