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

// ── Nuevos usuarios ────────────────────────────────────────────
const nuevosUsuarios = [
  { username: 'Marta',    email: 'marta@gmail.com'    },
  { username: 'Jorge',    email: 'jorge@gmail.com'    },
  { username: 'Carmen',   email: 'carmen@gmail.com'   },
  { username: 'David',    email: 'david@gmail.com'    },
  { username: 'Lucia',    email: 'lucia@gmail.com'    },
  { username: 'Javier',   email: 'javier@gmail.com'   },
  { username: 'Isabel',   email: 'isabel@gmail.com'   },
  { username: 'Miguel',   email: 'miguel@gmail.com'   },
  { username: 'Sara',     email: 'sara@gmail.com'     },
  { username: 'Antonio',  email: 'antonio@gmail.com'  },
  { username: 'Paula',    email: 'paula@gmail.com'    },
  { username: 'Raul',     email: 'raul@gmail.com'     },
  { username: 'Nuria',    email: 'nuria@gmail.com'    },
  { username: 'Victor',   email: 'victor@gmail.com'   },
  { username: 'Silvia',   email: 'silvia@gmail.com'   },
  { username: 'Roberto',  email: 'roberto@gmail.com'  },
  { username: 'Beatriz',  email: 'beatriz@gmail.com'  },
  { username: 'Fernando', email: 'fernando@gmail.com' },
  { username: 'Cristina', email: 'cristina@gmail.com' },
  { username: 'Andres',   email: 'andres@gmail.com'   },
];

// Reviews cortas por usuario (3 por usuario, en español sin tildes)
const reviewTexts = [
  "Una obra maestra del cine. Imposible no emocionarse.",
  "Gran actuacion de todo el reparto. La recomiendo.",
  "El guion es brillante, lleno de giros inesperados.",
  "Visualmente impresionante. Una experiencia unica.",
  "No me esperaba que me gustara tanto. Muy buena.",
  "La historia te atrapa desde el primer minuto.",
  "Uno de los mejores films que he visto en anos.",
  "El director demuestra una maestria increible.",
  "Me dejo pensando mucho tiempo despues de verla.",
  "Actuaciones sobresalientes en todos los papeles.",
  "La fotografia es preciosa, cada escena es un cuadro.",
  "Una pelicula que merece mucho mas reconocimiento.",
  "El ritmo es perfecto, nunca se hace pesada.",
  "La banda sonora acompana de manera excepcional.",
  "Terminas la pelicula con una sensacion increible.",
  "De las mejores de su genero sin duda alguna.",
  "La recomiendo a cualquiera que ame el buen cine.",
  "Me sorprendio gratamente, superando mis expectativas.",
  "Un clasico moderno que hay que ver obligatoriamente.",
  "Historia simple pero contada de forma magistral.",
];

// tmdb_ids disponibles (las que ya importamos + algunas nuevas)
const peliculas = [
  27205, 155, 157336, 680, 238, 424, 13, 769, 389, 278,
  550, 19404, 637, 807, 11216, 129, 497, 372058, 244786, 120,
  122, 240, 629, 289, 98, 901, 562, 10681, 14160, 1422,
];

function randomPastDate() {
  const daysAgo = Math.floor(Math.random() * 365) + 1;
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

function sample(arr, n) {
  return [...arr].sort(() => Math.random() - 0.5).slice(0, n);
}

function randomReview() {
  return reviewTexts[Math.floor(Math.random() * reviewTexts.length)];
}

console.log('Iniciando seed2...\n');
const password_hash = await bcrypt.hash('12345678', 10);

// 1. Insertar los 20 nuevos usuarios
const newUserIds = [];
for (const u of nuevosUsuarios) {
  try {
    await pool.execute(
      `INSERT IGNORE INTO users (username, email, password_hash) VALUES (?, ?, ?)`,
      [u.username, u.email, password_hash]
    );
    const [[row]] = await pool.execute(
      'SELECT id FROM users WHERE email = ?', [u.email]
    );
    newUserIds.push(row.id);
    console.log(`Usuario creado: ${u.username}`);
  } catch (e) {
    console.error(`Error con ${u.username}:`, e.message);
  }
}

// 2. Avatares con DiceBear PNG
console.log('\nAsignando avatares...');
for (const u of nuevosUsuarios) {
  const url = `https://api.dicebear.com/7.x/adventurer/png?seed=${u.username}`;
  await pool.execute('UPDATE users SET avatar_url = ? WHERE email = ?', [url, u.email]);
  console.log(`Avatar: ${u.username}`);
}

// 3. Obtener TODOS los usuarios para los follows
const [allUsers] = await pool.execute('SELECT id FROM users');
const allUserIds = allUsers.map(r => r.id);

// 4. Follows: cada nuevo usuario sigue a 10 aleatorios
console.log('\nCreando follows...');
for (const followerId of newUserIds) {
  const others = allUserIds.filter(id => id !== followerId);
  const toFollow = sample(others, 10);
  for (const followingId of toFollow) {
    try {
      await pool.execute(
        'INSERT IGNORE INTO follows (follower_id, following_id) VALUES (?, ?)',
        [followerId, followingId]
      );
    } catch (e) { /* duplicado */ }
  }
}
console.log('Follows creados');

// 5. Importar nuevas peliculas desde TMDB si no existen
console.log('\nImportando peliculas...');
for (const tmdbId of peliculas) {
  try {
    const [[existing]] = await pool.execute(
      'SELECT id FROM movies WHERE tmdb_id = ?', [tmdbId]
    );
    if (existing) continue;

    const res = await fetch(
      `https://api.themoviedb.org/3/movie/${tmdbId}?api_key=${process.env.TMDB_API_KEY}&language=es-ES`
    );
    const tmdb = await res.json();
    if (!tmdb.id) continue;

    await pool.execute(
      `INSERT IGNORE INTO movies (tmdb_id, title, release_date, description, poster_url, duration_min)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        tmdb.id, tmdb.title, tmdb.release_date || null,
        tmdb.overview || null,
        tmdb.poster_path ? `https://image.tmdb.org/t/p/w500${tmdb.poster_path}` : null,
        tmdb.runtime || null,
      ]
    );
    console.log(`Importada: ${tmdb.title}`);
  } catch (e) {
    console.error(`Error importando ${tmdbId}:`, e.message);
  }
}

// 6. Reviews: 10 peliculas por usuario, texto en 3 de ellas
console.log('\nCreando reviews...');
for (const userId of newUserIds) {
  const movieSample = sample(peliculas, 10);
  const withReviewIdx = sample([0,1,2,3,4,5,6,7,8,9], 3); // indices que llevan texto

  for (let i = 0; i < movieSample.length; i++) {
    const tmdbId = movieSample[i];
    try {
      const [[movie]] = await pool.execute(
        'SELECT id FROM movies WHERE tmdb_id = ?', [tmdbId]
      );
      if (!movie) continue;

      const rating    = Math.floor(Math.random() * 5) + 1;
      const createdAt = randomPastDate();
      const body      = withReviewIdx.includes(i) ? randomReview() : null;

      await pool.execute(
        `INSERT IGNORE INTO reviews (user_id, movie_id, rating, body, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [userId, movie.id, rating, body, createdAt, createdAt]
      );
    } catch (e) { /* duplicado */ }
  }
}
console.log('Reviews creadas');

// 7. Recalcular avg_rating
console.log('\nRecalculando avg_rating...');
await pool.execute(`
  UPDATE movies m
  SET avg_rating = (
    SELECT COALESCE(ROUND(AVG(rating), 2), 0)
    FROM reviews WHERE movie_id = m.id
  )
`);

await pool.end();
console.log('\nSeed2 completado.');
