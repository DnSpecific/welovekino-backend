import pool from '../config/db.js';
import {
  searchMovies,
  fetchMovieById,
  fetchMovieCredits,
  fetchMovieReleaseDates,
  fetchPopularMovies,
  fetchNowPlaying,
  fetchMoviesByGenre,
} from '../services/tmdb.service.js';

// Extrae el año de una fecha
// Acepta tanto strings "2024-03-15" como objetos Date que devuelve MySQL
function extractYear(date) {
  if (!date) return null;
  if (date instanceof Date) return String(date.getFullYear());
  if (typeof date === 'string') return date.split('-')[0];
  return null;
}

// Anade a una pelicula de TMDB el campo release_year y la URL completa del poster
function formatTmdbMovie(movie) {
  return {
    ...movie,
    release_year: extractYear(movie.release_date),
    poster_url: movie.poster_path
      ? `https://image.tmdb.org/t/p/w500${movie.poster_path}`
      : null,
  };
}

// Extrae la clasificacion por edades (PEGI) de los datos de TMDB
// Prioriza la clasificacion de Espana, si no existe usa la de EEUU
function extractCertification(releaseDatesData) {
  const results = releaseDatesData.results ?? [];
  for (const region of ['ES', 'US']) {
    const entry = results.find(r => r.iso_3166_1 === region);
    if (entry) {
      const cert = entry.release_dates.find(d => d.certification);
      if (cert) return cert.certification;
    }
  }
  return null;
}

// Extrae director, guionistas y los 10 primeros actores de los creditos de TMDB
function extractCredits(creditsData) {
  const crew = creditsData.crew ?? [];
  const cast = creditsData.cast ?? [];

  const directors = crew.filter(p => p.job === 'Director').map(p => p.name);
  const writers   = crew.filter(p => p.job === 'Screenplay' || p.job === 'Writer').map(p => p.name);
  const actors    = cast.slice(0, 10).map(p => ({
    name:      p.name,
    character: p.character,
    photo_url: p.profile_path
      ? `https://image.tmdb.org/t/p/w185${p.profile_path}`
      : null,
  }));

  return { directors, writers, actors };
}

// GET /movies/search?q=...&page=1
// Busca peliculas en TMDB por titulo
export async function search(req, res) {
  const { q, page = 1 } = req.query;
  if (!q) return res.status(400).json({ error: 'El parametro q es obligatorio' });

  try {
    const data = await searchMovies(q, page);
    data.results = data.results.map(formatTmdbMovie);
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: 'Error al consultar TMDB' });
  }
}

// GET /movies/popular?page=1&region=ES
// Devuelve las peliculas mas populares en TMDB
export async function popular(req, res) {
  try {
    const data = await fetchPopularMovies(req.query.page ?? 1, req.query.region ?? 'ES');
    data.results = data.results.map(formatTmdbMovie);
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: 'Error al consultar TMDB' });
  }
}

// GET /movies/now-playing?page=1&region=ES
// Devuelve las peliculas que estan ahora mismo en cines
export async function nowPlaying(req, res) {
  try {
    const data = await fetchNowPlaying(req.query.page ?? 1, req.query.region ?? 'ES');
    data.results = data.results.map(formatTmdbMovie);
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: 'Error al consultar TMDB' });
  }
}

// GET /movies/:tmdbId
// Devuelve el detalle completo de una pelicula: datos basicos + PEGI + creditos
// Si la pelicula no esta en nuestra BD la guardamos automaticamente la primera vez
export async function getMovie(req, res) {
  const tmdbId = Number(req.params.tmdbId);
  if (isNaN(tmdbId)) return res.status(400).json({ error: 'tmdbId invalido' });

  try {
    // Hacemos las tres llamadas a TMDB a la vez para que sea mas rapido
    const [tmdbMovie, creditsData, releaseDatesData] = await Promise.all([
      fetchMovieById(tmdbId),        // datos generales
      fetchMovieCredits(tmdbId),     // directores, actores, etc.
      fetchMovieReleaseDates(tmdbId), // clasificacion por edades
    ]);

    // Guardamos la pelicula en nuestra BD si no existia todavia
    const localMovie = await importMovie(tmdbMovie);

    const { directors, writers, actors } = extractCredits(creditsData);

    // Devolvemos una respuesta con todo combinado:
    // datos de nuestra BD (como avg_rating) + datos de TMDB (creditos, PEGI)
    res.json({
      id:            localMovie.id,
      tmdb_id:       localMovie.tmdb_id,
      title:         localMovie.title,
      description:   localMovie.description,
      poster_url:    localMovie.poster_url,
      release_date:  localMovie.release_date,
      release_year:  extractYear(localMovie.release_date),
      duration_min:  localMovie.duration_min,
      avg_rating:    localMovie.avg_rating,
      certification: extractCertification(releaseDatesData),
      directors,
      writers,
      actors,
      genres: (tmdbMovie.genres ?? []).map(g => g.name),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al obtener la pelicula' });
  }
}

// Guarda una pelicula de TMDB en nuestra base de datos si no existia ya
// Se usa internamente cuando alguien ve o valora una pelicula por primera vez
export async function importMovie(tmdb) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // INSERT IGNORE hace que no falle si la pelicula ya existe
    await conn.execute(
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

    const [[movie]] = await conn.execute(
      'SELECT * FROM movies WHERE tmdb_id = ?', [tmdb.id]
    );

    // Guardamos tambien los generos de la pelicula
    if (tmdb.genres?.length) {
      for (const g of tmdb.genres) {
        await conn.execute(
          'INSERT IGNORE INTO movie_genres (movie_id, genre_id) VALUES (?, ?)',
          [movie.id, g.id]
        );
      }
    }

    await conn.commit();
    return movie;
  } catch (err) {
    await conn.rollback(); // si algo falla deshacemos todo
    throw err;
  } finally {
    conn.release(); // siempre devolvemos la conexion al pool
  }
}

// Tabla con los IDs de genero en TMDB para las secciones de HomeFragment
const GENRE_IDS = {
  terror:            27,
  'ciencia-ficcion': 878,
  comedia:           35,
};

// GET /movies/genre/:genre?page=1
// Devuelve peliculas populares de un genero concreto
export async function byGenre(req, res) {
  const genreId = GENRE_IDS[req.params.genre];
  if (!genreId) {
    return res.status(400).json({ error: 'Genero no valido. Usa: terror, ciencia-ficcion, comedia' });
  }
  try {
    const data = await fetchMoviesByGenre(genreId, req.query.page ?? 1);
    data.results = data.results.map(formatTmdbMovie);
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: 'Error al consultar TMDB' });
  }
}

// GET /movies/recommend?genre_id=27
// Devuelve una pelicula aleatoria del genero indicado que el usuario no haya valorado todavia
// El parametro exclude permite pasar IDs de peliculas ya mostradas para no repetirlas
export async function recommend(req, res) {
  const genreId = parseInt(req.query.genre_id, 10);
  const exclude = req.query.exclude
    ? req.query.exclude.split(',').map(Number).filter(Boolean)
    : [];

  if (isNaN(genreId)) {
    return res.status(400).json({ error: 'genre_id es obligatorio' });
  }

  try {
    // Elegimos una pagina aleatoria para que no siempre salgan las mismas peliculas
    const page = Math.floor(Math.random() * 10) + 1;
    const data = await fetchMoviesByGenre(genreId, page);
    const results = data.results ?? [];

    // Obtenemos los IDs de peliculas que el usuario ya ha valorado
    const [reviewed] = await pool.execute(
      `SELECT m.tmdb_id FROM reviews r
       JOIN movies m ON m.id = r.movie_id
       WHERE r.user_id = ?`,
      [req.user.id]
    );
    const reviewedIds = new Set(reviewed.map(r => r.tmdb_id));

    // Filtramos: quitamos las ya valoradas, las ya mostradas en esta sesion y las sin poster
    const candidates = results.filter(m =>
      !reviewedIds.has(m.id) && !exclude.includes(m.id) && m.poster_path
    );

    // Si no quedan candidatas respondemos con 204 (sin contenido)
    if (candidates.length === 0) {
      return res.status(204).send();
    }

    // Elegimos una pelicula al azar de las candidatas
    const movie = candidates[Math.floor(Math.random() * candidates.length)];

    res.json({
      tmdb_id:      movie.id,
      title:        movie.title,
      release_year: movie.release_date ? movie.release_date.split('-')[0] : null,
      poster_url:   `https://image.tmdb.org/t/p/w500${movie.poster_path}`,
      description:  movie.overview ?? null,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al obtener recomendacion' });
  }
}