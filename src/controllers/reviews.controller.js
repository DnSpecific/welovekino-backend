import pool from '../config/db.js';
import { fetchMovieById } from '../services/tmdb.service.js';
import { importMovie } from './movies.controller.js';

// GET /movies/:tmdbId/reviews
// Devuelve todas las reviews de una pelicula ordenadas por fecha
export async function getMovieReviews(req, res) {
  const tmdbId = Number(req.params.tmdbId);
  try {
    const [reviews] = await pool.execute(
      `SELECT r.id, r.rating, r.body, r.created_at, r.updated_at,
              u.id AS user_id, u.username, u.avatar_url
       FROM reviews r
       JOIN movies m ON m.id = r.movie_id
       JOIN users u ON u.id = r.user_id
       WHERE m.tmdb_id = ?
       ORDER BY r.created_at DESC`,
      [tmdbId]
    );
    res.json(reviews);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
}

// POST /movies/:tmdbId/reviews
// Crea una review nueva para una pelicula
// Si la pelicula no existe en nuestra BD la importa automaticamente de TMDB
export async function createReview(req, res) {
  const tmdbId = Number(req.params.tmdbId);
  const { rating, body } = req.body;

  if (!rating) return res.status(400).json({ error: 'rating es obligatorio' });
  // La nota tiene que ser un multiplo de 0.5 entre 0.5 y 5
  if (rating < 0.5 || rating > 5 || (rating * 2) % 1 !== 0) {
    return res.status(400).json({ error: 'rating debe ser multiplo de 0.5 entre 0.5 y 5' });
  }

  try {
    // Si la pelicula no esta en nuestra BD la importamos primero
    let [[movie]] = await pool.execute('SELECT * FROM movies WHERE tmdb_id = ?', [tmdbId]);
    if (!movie) {
      const tmdb = await fetchMovieById(tmdbId);
      movie = await importMovie(tmdb);
    }

    await pool.execute(
      'INSERT INTO reviews (user_id, movie_id, rating, body) VALUES (?, ?, ?, ?)',
      [req.user.id, movie.id, rating, body ?? null]
    );

    // Devolvemos la review recien creada con los datos del usuario incluidos
    const [[review]] = await pool.execute(
      `SELECT r.*, u.username, u.avatar_url
       FROM reviews r JOIN users u ON u.id = r.user_id
       WHERE r.user_id = ? AND r.movie_id = ?`,
      [req.user.id, movie.id]
    );

    res.status(201).json(review);
  } catch (err) {
    // ER_DUP_ENTRY significa que el usuario ya tiene una review para esta pelicula
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Ya has escrito una review para esta pelicula' });
    }
    console.error(err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
}

// PATCH /reviews/:id
// Actualiza la nota o el texto de una review existente
// Solo el autor de la review puede editarla
export async function updateReview(req, res) {
  const { rating, body } = req.body;
  try {
    const [[review]] = await pool.execute(
      'SELECT * FROM reviews WHERE id = ?', [req.params.id]
    );
    if (!review) return res.status(404).json({ error: 'Review no encontrada' });
    // Comprobamos que la review pertenece al usuario autenticado
    if (review.user_id !== req.user.id) return res.status(403).json({ error: 'Sin permiso' });

    await pool.execute(
      'UPDATE reviews SET rating = ?, body = ? WHERE id = ?',
      [rating ?? review.rating, body ?? review.body, req.params.id]
    );

    const [[updated]] = await pool.execute(
      'SELECT * FROM reviews WHERE id = ?', [req.params.id]
    );
    res.json(updated);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
}

// DELETE /reviews/:id
// Elimina una review
// Solo el autor de la review puede borrarla
export async function deleteReview(req, res) {
  try {
    const [[review]] = await pool.execute(
      'SELECT * FROM reviews WHERE id = ?', [req.params.id]
    );
    if (!review) return res.status(404).json({ error: 'Review no encontrada' });
    if (review.user_id !== req.user.id) return res.status(403).json({ error: 'Sin permiso' });

    await pool.execute('DELETE FROM reviews WHERE id = ?', [req.params.id]);
    res.status(204).send(); // 204 = eliminado correctamente, sin contenido que devolver
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
}