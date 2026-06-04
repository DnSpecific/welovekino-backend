import bcrypt from 'bcryptjs';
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

function randomPastDate() {
  const daysAgo = Math.floor(Math.random() * 180) + 1;
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

function sample(arr, n) {
  return [...arr].sort(() => Math.random() - 0.5).slice(0, n);
}

const peliculas = [
  27205, 155, 157336, 680, 238, 424, 13, 769, 389, 278,
  550, 19404, 637, 807, 11216, 129, 497, 372058, 244786, 120,
];

console.log('Creando usuario Demo...\n');

// 1. Crear usuario
const password_hash = await bcrypt.hash('password', 10);
await pool.execute(
  `INSERT IGNORE INTO users (username, email, password_hash, avatar_url)
   VALUES (?, ?, ?, ?)`,
  [
    'Demo',
    'demo@gmail.com',
    password_hash,
    'https://api.dicebear.com/7.x/adventurer/png?seed=Demo',
  ]
);

const [[demo]] = await pool.execute(
  'SELECT id FROM users WHERE email = ?', ['demo@gmail.com']
);
const demoId = demo.id;
console.log(`Usuario Demo creado: ${demoId}`);

// 2. Seguir a 10 usuarios aleatorios
const [allUsers] = await pool.execute(
  'SELECT id FROM users WHERE id != ?', [demoId]
);
const toFollow = sample(allUsers.map(r => r.id), 10);
for (const followingId of toFollow) {
  await pool.execute(
    'INSERT IGNORE INTO follows (follower_id, following_id) VALUES (?, ?)',
    [demoId, followingId]
  );
}
console.log('Siguiendo a 10 usuarios');

// 3. Dar nota a 10 peliculas aleatorias
const movieSample = sample(peliculas, 10);
for (const tmdbId of movieSample) {
  const [[movie]] = await pool.execute(
    'SELECT id FROM movies WHERE tmdb_id = ?', [tmdbId]
  );
  if (!movie) continue;

  const rating    = Math.floor(Math.random() * 5) + 1;
  const createdAt = randomPastDate();
  await pool.execute(
    `INSERT IGNORE INTO reviews (user_id, movie_id, rating, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)`,
    [demoId, movie.id, rating, createdAt, createdAt]
  );
}
console.log('10 reviews creadas');

// 4. Recalcular avg_rating
await pool.execute(`
  UPDATE movies m
  SET avg_rating = (
    SELECT COALESCE(ROUND(AVG(rating), 2), 0)
    FROM reviews WHERE movie_id = m.id
  )
`);

await pool.end();
console.log('\nUsuario Demo listo.');
console.log('Email: demo@gmail.com');
console.log('Password: password');
