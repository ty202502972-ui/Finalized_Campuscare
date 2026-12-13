import fs from 'node:fs';
import path from 'node:path';
import { authenticate } from '@google-cloud/local-auth';
import { GMAIL_SEND_SCOPE } from '../config/gmailApi.cjs';

const keyfilePath = process.argv[2] ? path.resolve(process.argv[2]) : '';
if (!keyfilePath || !fs.existsSync(keyfilePath)) {
  console.error('Usage: node scripts/authorizeGmailSender.mjs <path-to-downloaded-desktop-client-json>');
  process.exit(1);
}

try {
  const keyFile = JSON.parse(fs.readFileSync(keyfilePath, 'utf8'));
  const credentials = keyFile.installed || keyFile.web;
  if (!credentials?.client_id || !credentials?.client_secret) {
    throw new Error('The selected JSON file does not contain an OAuth client ID and secret.');
  }

  console.log('A browser window will open. Sign in as the Gmail account CampusCare will send from.');
  const auth = await authenticate({ keyfilePath, scopes: [GMAIL_SEND_SCOPE] });
  const refreshToken = auth.credentials.refresh_token;
  if (!refreshToken) {
    throw new Error(
      'Google did not return a refresh token. Revoke this app under your Google Account security settings, then run this authorization again.',
    );
  }

  console.log('\nAuthorization succeeded. Add these values privately to your local .env and Render backend environment:');
  console.log(`GMAIL_USER=the-sender-account@gmail.com`);
  console.log(`GMAIL_OAUTH_CLIENT_ID=${credentials.client_id}`);
  console.log(`GMAIL_OAUTH_CLIENT_SECRET=${credentials.client_secret}`);
  console.log(`GMAIL_OAUTH_REFRESH_TOKEN=${refreshToken}`);
  console.log('\nReplace GMAIL_USER with the Gmail account you authorized. Do not paste these values into chat or commit them.');
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Gmail authorization failed.');
  process.exitCode = 1;
}

