import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server.js';
import LandingPage from './pages/Landing';

// Render the actual marketing component, not a separate crawler-only page.
export function renderHomepage() {
  return renderToString(
    <StaticRouter location="/">
      <LandingPage />
    </StaticRouter>,
  );
}
