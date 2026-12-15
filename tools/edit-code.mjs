// Make an edit code for someone who signed up before edit codes existed (or lost theirs).
//
// Only do this when the request came FROM the email address on the pin (same check as removals).
//
//   node tools/edit-code.mjs person@example.com
//
// It prints:
//   1. a command to check the pin exists (paste into Cloudflare: D1 > livecarnivore > Console)
//   2. a command that saves the new code (only its scrambled hash is stored, like a password)
//   3. a reply you can copy into your email
// Running it again for the same person makes a new code; the old one stops working once you paste step 2.
import { newEditCode, editHash } from "../src/api/carnivore.js";

const email = String(process.argv[2] || "").trim().toLowerCase();
if (!/^[^@\s'"]+@[^@\s'"]+\.[^@\s'"]+$/.test(email)) {
  console.error("Usage: node tools/edit-code.mjs person@example.com");
  process.exit(1);
}

const code = newEditCode();
const hash = await editHash(email, code);

console.log(`
Edit code for ${email}:  ${code}

1) Check the pin exists (should show one row):
SELECT id, name, created, edit_hash IS NOT NULL AS has_code FROM cm_participants WHERE email = '${email}';

2) Save the code:
UPDATE cm_participants SET edit_hash = '${hash}' WHERE email = '${email}';

3) Reply:
Hi! Here's your Live Carnivore edit code: ${code}
To change your pin, go to https://livecarnivore.org/#join, sign up again with this same email,
click "Already on the map? Change your pin" and enter the code. Keep it somewhere safe.
`);
