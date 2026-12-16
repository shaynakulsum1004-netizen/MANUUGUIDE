// Usage: npm run hash -- "YourStrongPassword"
const bcrypt = require('bcryptjs');
if (!process.argv[2]) { console.log('Usage: npm run hash -- "password"'); process.exit(1); }
console.log(bcrypt.hashSync(process.argv[2], 12));
