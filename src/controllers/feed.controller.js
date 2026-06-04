import pool from '../config/db.js';

// GET /api/feed
// Devuelve las reviews recientes de los usuarios que sigue el usuario autenticado
// Ordenadas por fecha de actualizacion para que las reviews editadas suban arriba
export async function getFeed(req, res) {
  const page   = parseInt(req.query.page  ?? 1,  10);
  const limit  = parseInt(req.query.limit ?? 20, 10);
  const offset = (page - 1) * limit;

  try {
    // Nota: LIMIT y OFFSET se ponen directamente en la query como numeros
    // porque mysql2 no acepta parametros ? para LIMIT/OFFSET cuando hay
    // una subconsulta con IN en la misma query
    const [reviews] = await pool.query(
      `SELECT
         r.id, r.rating, r.body, r.updated_at AS created_at,
         u.id        AS user_id,
         u.username,
         u.avatar_url,
         m.tmdb_id,
         m.title,
         m.poster_url,
         YEAR(m.release_date) AS release_year
       FROM reviews r
       JOIN users u ON u.id = r.user_id
       JOIN movies m ON m.id = r.movie_id
       WHERE r.user_id IN (
         SELECT following_id FROM follows WHERE follower_id = ?
       )
       ORDER BY r.updated_at DESC
       LIMIT ${limit} OFFSET ${offset}`,
      [req.user.id]
    );

    res.json({ page, limit, results: reviews });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
}