import express from 'express';
import path from 'path';

// Keep aligned with the non-wildcard Routes in apps/web/src/App.tsx.
export const spaPaths = [
  '/', '/login', '/register', '/app', '/landing', '/quick-start',
  '/quick-start/run', '/demo', '/demo-showcase', '/admin/voice-lab',
  '/pricing', '/terms', '/blind-timer', '/blind-timer/:code',
  '/unsubscribe/:token', '/reset-password', '/tournament/:id',
  '/join/group/:inviteCode', '/join/league/:inviteCode', '/join/:inviteCode',
  '/lobby/:id', '/checkin/:id', '/bust/:id', '/addon/:id',
  '/league/:leagueId/event/:eventId', '/league-knockout/:token',
  '/league-guest-claim', '/tv', '/tv/:code', '/pay/:id',
  '/pocket-admin/:id', '/cash-games/:id/admin',
];

export function mountWebRoutes(app: express.Express, webDistPath: string) {
  const seoStaticPaths = [
    '/poker-timer',
    '/poker-tournament-clock',
    '/poker-tournament-director',
    '/home-poker-tournament',
    '/poker-blinds-schedule',
    '/poker-chip-calculator',
    '/poker-payout-calculator',
    '/poker-bounty-tournament',
    '/poker-rebuy-add-on-rules',
    '/home-poker-league',
    '/poker-night-checklist',
    '/pricing',
    '/terms',
  ];
  const seoStaticPathSet = new Set(seoStaticPaths);
  const publicHostnames = new Set(['thepokerplanner.com', 'www.thepokerplanner.com']);
  const appHostnames = new Set(['app.thepokerplanner.com']);
  const appOnlyPathPrefixes = [
    '/app',
    '/login',
    '/register',
    '/reset-password',
    '/tournament',
    '/league',
    '/league-knockout',
    '/league-guest-claim',
    '/tv',
    '/pay',
    '/pocket-admin',
    '/cash-games',
    '/join',
    '/lobby',
    '/checkin',
    '/bust',
    '/addon',
    '/blind-timer',
    '/unsubscribe',
  ];

  function cleanHostname(req: express.Request) {
    return req.hostname.toLowerCase().replace(/:\d+$/, '');
  }

  function pathWithoutTrailingSlash(reqPath: string) {
    return reqPath === '/' ? '/' : reqPath.replace(/\/$/, '');
  }

  function isAppOnlyPath(reqPath: string) {
    const normalizedPath = pathWithoutTrailingSlash(reqPath);
    return appOnlyPathPrefixes.some((prefix) => normalizedPath === prefix || normalizedPath.startsWith(`${prefix}/`));
  }

  function queryStringFromOriginalUrl(originalUrl: string) {
    const queryStart = originalUrl.indexOf('?');
    return queryStart >= 0 ? originalUrl.slice(queryStart) : '';
  }

  app.use((req, res, next) => {
    const hostname = cleanHostname(req);
    const normalizedPath = pathWithoutTrailingSlash(req.path);
    const originalUrl = req.originalUrl || req.url;

    if (appHostnames.has(hostname)) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      if (seoStaticPathSet.has(normalizedPath)) {
        res.redirect(301, `https://thepokerplanner.com${normalizedPath}/${queryStringFromOriginalUrl(originalUrl)}`);
        return;
      }
    }

    next();
  });

  app.get(spaPaths, (req, res, next) => {
    if (publicHostnames.has(cleanHostname(req)) && isAppOnlyPath(req.path)) {
      res.redirect(301, `https://app.thepokerplanner.com${req.originalUrl || req.url}`);
      return;
    }
    next();
  });

  // Only the public marketing homepage is prerendered. The application
  // subdomain and its authenticated root still use the original SPA shell.
  app.get(['/', '/landing'], (req, res, next) => {
    if (!publicHostnames.has(cleanHostname(req))) {
      next();
      return;
    }
    res.sendFile(path.join(webDistPath, '.homepage.html'), { dotfiles: 'allow' });
  });

  app.get('/404.html', (_req, res) => {
    res.status(404).sendFile(path.join(webDistPath, '404.html'));
  });

  app.use(express.static(webDistPath));

  app.get(seoStaticPaths, (req, res) => {
    res.sendFile(path.join(webDistPath, req.path, 'index.html'));
  });

  // Match the actual client routes, including parameterized player/invite
  // links. Returning the SPA shell for arbitrary paths creates soft 404s.
  app.get(spaPaths, (_req, res) => {
    res.sendFile(path.join(webDistPath, 'index.html'));
  });

  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io') || req.path === '/healthz') {
      next();
      return;
    }
    res.status(404).sendFile(path.join(webDistPath, '404.html'));
  });
}
