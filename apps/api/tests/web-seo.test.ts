import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import express from 'express';
import { mountWebRoutes, spaPaths } from '../src/webRoutes';

const dist = path.resolve(__dirname, '../../web/dist');

test('SPA route list remains aligned with the client Router', () => {
  const client = readFileSync(path.resolve(__dirname, '../../web/src/App.tsx'), 'utf8');
  const paths = Array.from(client.matchAll(/\bpath="([^"]+)"/g), (match) => match[1])
    .filter((route) => route !== '*');
  assert.deepEqual([...spaPaths].sort(), paths.sort());
});

test('production routing serves prerendered homepage, genuine 404 and valid SPA deep links', async () => {
  const app = express();
  app.set('trust proxy', 1);
  app.get('/healthz', (_req, res) => res.json({ ok: true }));
  app.get('/api/test', (_req, res) => res.json({ ok: true }));
  mountWebRoutes(app, dist);
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  try {
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const base = `http://127.0.0.1:${address.port}`;
    const request = (url: string, host = 'thepokerplanner.com', method = 'GET') =>
      fetch(base + url, { headers: { 'X-Forwarded-Host': host }, redirect: 'manual', method });

    const home = await request('/');
    assert.equal(home.status, 200);
    const homepage = await home.text();
    assert.match(homepage, /<h1[^>]*>.*Build\./);
    assert.match(homepage, /href="\/home-poker-league\/"/);
    assert.match(homepage, /href="\/poker-tournament-clock\/"/);
    assert.match(homepage, /<link rel="canonical" href="https:\/\/thepokerplanner\.com\//);
    assert.match(homepage, /type="module"/);
    assert.equal((await request('/', 'thepokerplanner.com', 'HEAD')).status, 200);

    const appHome = await request('/', 'app.thepokerplanner.com');
    assert.equal(appHome.status, 200);
    assert.equal(appHome.headers.get('x-robots-tag'), 'noindex, nofollow');
    assert.match(await appHome.text(), /<div id="root"><\/div>/);

    for (const invalid of ['/not-a-real-url', '/league/foo/invalid', '/404.html', '/assets/not-found.js', '/.homepage.html']) {
      const result = await request(invalid);
      assert.equal(result.status, 404, invalid);
      const html = await result.text();
      assert.match(html, /Page not found/);
      assert.doesNotMatch(html, /rel="canonical"/);
    }
    assert.equal((await request('/no-page', 'app.thepokerplanner.com')).status, 404);
    assert.equal((await request('/no-page', 'thepokerplanner.com', 'HEAD')).status, 404);

    for (const route of spaPaths.filter((route) => route !== '/pricing' && route !== '/terms')) {
      const url = route.replace(/:[\w]+/g, 'test-id');
      const result = await request(url, 'app.thepokerplanner.com');
      assert.equal(result.status, 200, url);
      assert.match(await result.text(), /<div id="root"><\/div>/);
    }
    const invite = await request('/join/group/sample?source=invite');
    assert.equal(invite.status, 301);
    assert.equal(invite.headers.get('location'), 'https://app.thepokerplanner.com/join/group/sample?source=invite');
    const clock = await request('/poker-tournament-clock/');
    assert.equal(clock.status, 200);
    assert.match(await clock.text(), /<h1/);
    const seoRedirect = await request('/poker-tournament-clock/?source=test', 'app.thepokerplanner.com');
    assert.equal(seoRedirect.status, 301);
    assert.equal(seoRedirect.headers.get('location'), 'https://thepokerplanner.com/poker-tournament-clock/?source=test');
    for (const url of ['/api/test', '/healthz']) {
      const result = await request(url);
      assert.deepEqual(await result.json(), { ok: true });
    }
    const missingApi = await request('/api/not-a-route');
    assert.equal(missingApi.status, 404);
    assert.doesNotMatch(await missingApi.text(), /ThePokerPlanner/);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
