// npm run setup  → creates .env with a random admin password (printed once) and JWT secret.
const fs = require('fs'), crypto = require('crypto'), bcrypt = require('bcryptjs');
if (fs.existsSync('.env')) { console.log('.env already exists - leaving it untouched.'); process.exit(0); }
const pass = crypto.randomBytes(9).toString('base64url');
fs.writeFileSync('.env', `ADMIN_USER=admin\nADMIN_PASS_HASH='${bcrypt.hashSync(pass, 12)}'\nJWT_SECRET=${crypto.randomBytes(48).toString('hex')}\nPORT=3000\n# set NODE_ENV=production when hosted on https\n`);
console.log(`Created .env\n  Admin user: admin\n  Password:   ${pass}\n(Save it now - it is not stored anywhere in plain text. Change it any time with: npm run hash -- "NewPassword")`);
