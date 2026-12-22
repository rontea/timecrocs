import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const CONFIG_PATH = path.join(ROOT, 'admin-config.json');
const TEMPLATE_PATH = path.join(ROOT, 'firestore.rules');
const OUTPUT_PATH = path.join(ROOT, 'firestore.local.rules');
const PLACEHOLDER_REGEX = /function\s+bootstrapAdminEmail\(\)\s*\{\s*return\s*'';\s*\}/g;
const EMAIL_REGEX = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;

if (!fs.existsSync(CONFIG_PATH)) {
  console.error(
    'Missing admin-config.json. Copy admin-config.example.json to admin-config.json and set "bootstrapAdminEmail" first.'
  );
  process.exit(1);
}

let parsed;
try {
  parsed = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
} catch (err) {
  console.error(`Invalid JSON in admin-config.json: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}

const rawEmail = typeof parsed?.bootstrapAdminEmail === 'string' ? parsed.bootstrapAdminEmail : '';
const email = rawEmail.trim().toLowerCase();

if (!email || !EMAIL_REGEX.test(email) || email.length > 320) {
  console.error(
    'Invalid or empty "bootstrapAdminEmail" in admin-config.json. Provide a valid Google email address (e.g., "you@example.com").'
  );
  process.exit(1);
}

if (!fs.existsSync(TEMPLATE_PATH)) {
  console.error('Missing firestore.rules template.');
  process.exit(1);
}

const template = fs.readFileSync(TEMPLATE_PATH, 'utf8');
const matches = template.match(PLACEHOLDER_REGEX) || [];

if (matches.length !== 1) {
  console.error(
    `Expected exactly 1 blank bootstrapAdminEmail() function in firestore.rules, found ${matches.length}. Aborting so rules are not misconfigured.`
  );
  process.exit(1);
}

const generated = template.replace(
  PLACEHOLDER_REGEX,
  `function bootstrapAdminEmail() {\n  return '${email}';\n}`
);
fs.writeFileSync(OUTPUT_PATH, generated, 'utf8');
console.log('Generated firestore.local.rules from admin-config.json (gitignored).');
console.log('Next step: npx eslint firestore.local.rules && firebase deploy --only firestore:rules');
