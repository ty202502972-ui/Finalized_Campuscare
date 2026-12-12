const fs = require('node:fs');
const path = require('node:path');
const dotenv = require('dotenv');

const projectRoot = path.resolve(__dirname, '..');
const parentEnvPath = path.resolve(projectRoot, '..', '.env');
const projectEnvPath = path.join(projectRoot, '.env');
const envPath = fs.existsSync(parentEnvPath) ? parentEnvPath : projectEnvPath;

module.exports = dotenv.config({ path: envPath });
