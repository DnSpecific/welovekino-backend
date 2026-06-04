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

// ── Datos ──────────────────────────────────────────────────────

const usuarios = [
  { username: 'Ana',     email: 'ana@gmail.com'     },
  { username: 'Luis',    email: 'luis@gmail.com'    },
  { username: 'Maria',   email: 'maria@gmail.com'   },
  { username: 'Carlos',  email: 'carlos@gmail.com'  },
  { username: 'Sofia',   email: 'sofia@gmail.com'   },
  { username: 'Pablo',   email: 'pablo@gmail.com'   },
  { username: 'Laura',   email: 'laura@gmail.com'   },
  { username: 'Diego',   email: 'diego@gmail.com'   },
  { username: 'Elena',   email: 'elena@gmail.com'   },
  { username: 'Marcos',  email: 'marcos@gmail.com'  },
];

// tmdb_ids de películas conocidas
const peliculas = [
  27205,   // Inception
  155,     // The Dark Knight
  157336,  // Interstellar
  680,     // Pulp Fiction
  238,     // El Padrino
  424,     // La lista de Schindler
  13,      // Forrest Gump
  769,     // GoodFellas
  389,     //12 Angry Men
  278,     // The Shawshank Redemption
  550,     // Fight Club
  19404,   // Dilwale Dulhania Le Jayenge
];

// ── Helpers ────────────────────────────────────────────────────

// Fecha aleatoria entre hace 1 y 180 días
function randomPastDate() {
  const daysAgo = Math.floor(Math.random() * 180) + 1;
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

// Mezcla un array y devuelve los primeros n elementos
function sample(arr, n) {
  return [...arr].sort(() => Math.random() - 0.5).slice(0, n);
}

// ── Seed ───────────────────────────────────────────────────────

console.log('🌱 Iniciando seed...');
const password_hash = await bcrypt.hash('12345678', 10);

// 1. Insertar usuarios
const userIds = [];
for (const u of usuarios) {
  try {
    await pool.execute(
      `INSERT IGNORE INTO users (username, email, password_hash) VALUES (?, ?, ?)`,
      [u.username, u.email, password_hash]
    );
    const [[row]] = await pool.execute(
      'SELECT id FROM users WHERE email = ?', [u.email]
    );
    userIds.push(row.id);
    console.log(`✅ Usuario creado: ${u.username}`);
  } catch (e) {
    console.error(`❌ Error con ${u.username}:`, e.message);
  }
}

// 2. Follows: cada usuario sigue a 5 aleatorios (sin seguirse a sí mismo)
console.log('\n👥 Creando follows...');
for (const followerId of userIds) {
  const otherIds = userIds.filter(id => id !== followerId);
  const toFollow = sample(otherIds, 5);
  for (const followingId of toFollow) {
    try {
      await pool.execute(
        'INSERT IGNORE INTO follows (follower_id, following_id) VALUES (?, ?)',
        [followerId, followingId]
      );
    } catch (e) { /* duplicado, ignoramos */ }
  }
}
console.log('✅ Follows creados');

// 3. Importar películas desde TMDB y crear reviews
console.log('\n🎬 Importando películas y creando reviews...');

for (const tmdbId of peliculas) {
  try {
    // Importar película si no existe
    const res = await fetch(
      `https://api.themoviedb.org/3/movie/${tmdbId}?api_key=${process.env.TMDB_API_KEY}&language=es-ES`
    );
    const tmdb = await res.json();

    await pool.execute(
      `INSERT IGNORE INTO movies (tmdb_id, title, release_date, description, poster_url, duration_min)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        tmdb.id,
        tmdb.title,
        tmdb.release_date || null,
        tmdb.overview    || null,
        tmdb.poster_path ? `https://image.tmdb.org/t/p/w500${tmdb.poster_path}` : null,
        tmdb.runtime     || null,
      ]
    );

    // Insertar géneros
    if (tmdb.genres?.length) {
      const [[movie]] = await pool.execute(
        'SELECT id FROM movies WHERE tmdb_id = ?', [tmdbId]
      );
      for (const g of tmdb.genres) {
        await pool.execute(
          'INSERT IGNORE INTO movie_genres (movie_id, genre_id) VALUES (?, ?)',
          [movie.id, g.id]
        );
      }
    }

    console.log(`  ✅ Película importada: ${tmdb.title}`);
  } catch (e) {
    console.error(`  ❌ Error importando tmdbId ${tmdbId}:`, e.message);
  }
}

// 4. Crear 4 reviews por usuario con películas aleatorias y fechas pasadas
console.log('\n⭐ Creando reviews...');
for (const userId of userIds) {
  const moviesSample = sample(peliculas, 4);
  for (const tmdbId of moviesSample) {
    try {
      const [[movie]] = await pool.execute(
        'SELECT id FROM movies WHERE tmdb_id = ?', [tmdbId]
      );
      if (!movie) continue;

      const rating    = (Math.floor(Math.random() * 5) + 1); // 1 a 5
      const createdAt = randomPastDate();

      await pool.execute(
        `INSERT IGNORE INTO reviews (user_id, movie_id, rating, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)`,
        [userId, movie.id, rating, createdAt, createdAt]
      );
    } catch (e) { /* duplicado usuario+película, ignoramos */ }
  }
}
console.log('✅ Reviews creadas');

// 5. Recalcular avg_rating de todas las películas
console.log('\n🔄 Recalculando avg_rating...');
await pool.execute(`
  UPDATE movies m
  SET avg_rating = (
    SELECT COALESCE(ROUND(AVG(rating), 2), 0)
    FROM reviews WHERE movie_id = m.id
  )
`);
console.log('✅ avg_rating actualizado');

await pool.end();
console.log('\n🎉 Seed completado.');
