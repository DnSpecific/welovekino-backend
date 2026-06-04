import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

const pool = await mysql.createPool({
  host:     process.env.DB_HOST,
  port:     process.env.DB_PORT,
  user:     process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

// DiceBear genera avatares únicos en PNG listos para usar con Glide
// Cada seed produce un avatar diferente
const avatares = [
  { email: 'ana@gmail.com',    url: 'https://api.dicebear.com/7.x/adventurer/png?seed=Ana' },
  { email: 'luis@gmail.com',   url: 'https://api.dicebear.com/7.x/adventurer/png?seed=Luis' },
  { email: 'maria@gmail.com',  url: 'https://api.dicebear.com/7.x/adventurer/png?seed=Maria' },
  { email: 'carlos@gmail.com', url: 'https://api.dicebear.com/7.x/adventurer/png?seed=Carlos' },
  { email: 'sofia@gmail.com',  url: 'https://api.dicebear.com/7.x/adventurer/png?seed=Sofia' },
  { email: 'pablo@gmail.com',  url: 'https://api.dicebear.com/7.x/adventurer/png?seed=Pablo' },
  { email: 'laura@gmail.com',  url: 'https://api.dicebear.com/7.x/adventurer/png?seed=Laura' },
  { email: 'diego@gmail.com',  url: 'https://api.dicebear.com/7.x/adventurer/png?seed=Diego' },
  { email: 'elena@gmail.com',  url: 'https://api.dicebear.com/7.x/adventurer/png?seed=Elena' },
  { email: 'marcos@gmail.com', url: 'https://api.dicebear.com/7.x/adventurer/png?seed=Marcos' },
];

console.log('🖼️  Asignando avatares...');
for (const { email, url } of avatares) {
  await pool.execute(
    'UPDATE users SET avatar_url = ? WHERE email = ?',
    [url, email]
  );
  console.log(`✅ ${email}`);
}

await pool.end();
console.log('\n🎉 Avatares asignados.');
