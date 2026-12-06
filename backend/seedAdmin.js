require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('./db');

async function seed() {
  const hash = await bcrypt.hash('Admin@123', 10);
  await pool.query(
    `INSERT INTO users (full_name, email, password_hash, role, status)
     VALUES (?, ?, ?, 'admin', 'approved')`,
    ['System Admin', 'admin@intellitest.com', hash]
  );
  console.log('Admin created: admin@intellitest.com / Admin@123');
  process.exit();
}

seed().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
