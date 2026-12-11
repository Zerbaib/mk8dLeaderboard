// Folders of the project, in one place (files are moved around, these stay right)
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const PUBLIC = path.join(ROOT, 'public');

module.exports = {
  ROOT,
  PUBLIC,
  IMG: path.join(PUBLIC, 'img'),
  UPLOADS: path.join(ROOT, 'uploads'),
  DATA: path.join(ROOT, 'data'),
  VIEWS: path.join(ROOT, 'src', 'views'),
  NODE_MODULES: path.join(ROOT, 'node_modules'),
};
