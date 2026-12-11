// Settings read from .env that several files need
const PORT = Number(process.env.PORT || 3000);
// Public address of the site (https://...), without the trailing slash; '' when not set
const PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/$/, '');

module.exports = {
  PORT,
  PUBLIC_URL,
  // Same, falling back to the local address (links in Discord messages during local tests)
  SITE_URL: PUBLIC_URL || `http://localhost:${PORT}`,
};
