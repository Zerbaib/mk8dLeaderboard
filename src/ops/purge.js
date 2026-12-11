// Data retention: rejected submissions (and their files) are deleted after N days,
// submissions never verified on Discord after 24 hours
const path = require('path');
const fs = require('fs');
const paths = require('../config/paths');
const store = require('../db');
const LEGAL = require('../config/legal');

function purge() {
  try {
    const files = [...store.purgeRejected(LEGAL.rejectedRetentionDays), ...store.purgeUnverified(24)];
    files.forEach((f) => fs.unlink(path.join(paths.UPLOADS, path.basename(f)), () => {}));
    if (files.length) console.log(`[purge] ${files.length} proof file(s) of rejected or unverified submissions deleted.`);
  } catch (e) { console.error('[purge]', e.message); }
}

function start() {
  purge();
  setInterval(purge, 60 * 60 * 1000).unref();
}

module.exports = { purge, start };
