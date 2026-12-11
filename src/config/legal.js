// Information displayed on the legal pages (set them in .env)
const { PORT } = require('./env');

const LEGAL = {
  siteName: process.env.SITE_NAME || 'MK8DX Times',
  // URL shown on the legal pages; falls back to PUBLIC_URL
  siteUrl: (process.env.LEGAL_SITE_URL || process.env.PUBLIC_URL || `http://localhost:${PORT}`).replace(/\/$/, ''),
  owner: process.env.LEGAL_OWNER_NAME || '[Publisher name]',
  ownerAddress: process.env.LEGAL_OWNER_ADDRESS || '[Postal address]',
  contactEmail: process.env.LEGAL_CONTACT_EMAIL || '[contact@example.com]',
  hostName: process.env.LEGAL_HOST_NAME || '[Hosting provider]',
  hostAddress: process.env.LEGAL_HOST_ADDRESS || '[Hosting provider address]',
  discordInvite: process.env.DISCORD_INVITE_URL || '',
  rejectedRetentionDays: Number(process.env.REJECTED_RETENTION_DAYS || 30),
  updated: '2026-12-11',
};

module.exports = LEGAL;
