import pool from '../config/db.js';

// GET /users/:id
// Devuelve el perfil publico de un usuario con sus contadores de seguidores, seguidos y reviews
export async function getUser(req, res) {
  try {
    const [[user]] = await pool.execute(
      `SELECT u.id, u.username, u.bio, u.avatar_url, u.created_at,
              (SELECT COUNT(*) FROM follows WHERE following_id = u.id) AS followers_count,
              (SELECT COUNT(*) FROM follows WHERE follower_id  = u.id) AS following_count,
              (SELECT COUNT(*) FROM reviews  WHERE user_id    = u.id) AS reviews_count
       FROM users u WHERE u.id = ?`,
      [req.params.id]
    );
    if (!user) return res.status(404).json({ error: 'Usuario no encontrado' });
    res.json(user);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
}

// GET /users/:id/reviews
// Devuelve todas las reviews escritas por un usuario
export async function getUserReviews(req, res) {
  try {
    const [reviews] = await pool.execute(
      `SELECT r.id, r.rating, r.body, r.created_at, r.updated_at,
              m.tmdb_id, m.title, m.poster_url,
              YEAR(m.release_date) AS release_year
       FROM reviews r
       JOIN movies m ON m.id = r.movie_id
       WHERE r.user_id = ?
       ORDER BY r.created_at DESC`,
      [req.params.id]
    );
    res.json(reviews);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
}

// PATCH /users/me
// Actualiza el perfil del usuario autenticado
// Solo actualiza los campos que llegan en el body para no borrar los demas
export async function updateMe(req, res) {
  try {
    const fields = [];
    const values = [];

    // Construimos la query dinamicamente con solo los campos enviados
    if (req.body.bio !== undefined) {
      fields.push('bio = ?');
      values.push(req.body.bio ?? null);
    }
    if (req.body.avatar_url !== undefined) {
      fields.push('avatar_url = ?');
      values.push(req.body.avatar_url ?? null);
    }

    if (fields.length === 0) {
      return res.status(400).json({ error: 'No hay campos para actualizar' });
    }

    values.push(req.user.id);
    await pool.execute(
      `UPDATE users SET ${fields.join(', ')} WHERE id = ?`,
      values
    );

    const [[user]] = await pool.execute(
      'SELECT id, username, email, bio, avatar_url, created_at FROM users WHERE id = ?',
      [req.user.id]
    );
    res.json(user);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
}

// GET /users/me/profile
// Devuelve el perfil completo del usuario autenticado:
// datos personales + contadores + ultimas 10 reviews
export async function getMyProfile(req, res) {
  try {
    const [[user]] = await pool.execute(
      'SELECT id, username, email, bio, avatar_url, created_at FROM users WHERE id = ?',
      [req.user.id]
    );

    const [[{ followers_count }]] = await pool.execute(
      'SELECT COUNT(*) AS followers_count FROM follows WHERE following_id = ?',
      [req.user.id]
    );

    const [[{ following_count }]] = await pool.execute(
      'SELECT COUNT(*) AS following_count FROM follows WHERE follower_id = ?',
      [req.user.id]
    );

    const [[{ reviews_count }]] = await pool.execute(
      'SELECT COUNT(*) AS reviews_count FROM reviews WHERE user_id = ?',
      [req.user.id]
    );

    const [recent_reviews] = await pool.execute(
      `SELECT r.id, r.rating, r.body, r.created_at,
              m.tmdb_id, m.title, m.poster_url,
              YEAR(m.release_date) AS release_year
       FROM reviews r
       JOIN movies m ON m.id = r.movie_id
       WHERE r.user_id = ?
       ORDER BY r.created_at DESC
       LIMIT 10`,
      [req.user.id]
    );

    // Combinamos todos los datos en una sola respuesta
    res.json({ ...user, followers_count, following_count, reviews_count, recent_reviews });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
}

// GET /users/me/stats
// Devuelve cuantas peliculas ha valorado el usuario con cada puntuacion (1-5 estrellas)
export async function getMyStats(req, res) {
  try {
    const [rows] = await pool.execute(
      `SELECT FLOOR(rating) AS stars, COUNT(*) AS total
       FROM reviews
       WHERE user_id = ?
       GROUP BY FLOOR(rating)
       ORDER BY stars`,
      [req.user.id]
    );

    // Creamos el objeto con las 5 estrellas posibles, poniendo 0 en las que no tienen reviews
    const stats = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const row of rows) {
      stats[row.stars] = row.total;
    }

    res.json(stats);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
}

// GET /users/me/reviews-by-rating?stars=3
// Devuelve las peliculas que el usuario autenticado ha valorado con X estrellas
export async function getReviewsByRating(req, res) {
  const stars = parseInt(req.query.stars, 10);
  if (isNaN(stars) || stars < 1 || stars > 5) {
    return res.status(400).json({ error: 'El parametro stars debe ser entre 1 y 5' });
  }
  try {
    const [reviews] = await pool.execute(
      `SELECT m.tmdb_id, m.title, m.poster_url,
              YEAR(m.release_date) AS release_year,
              r.rating
       FROM reviews r
       JOIN movies m ON m.id = r.movie_id
       WHERE r.user_id = ? AND FLOOR(r.rating) = ?
       ORDER BY r.created_at DESC`,
      [req.user.id, stars]
    );
    res.json(reviews);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
}

// GET /users/:id/stats
// Igual que getMyStats pero para cualquier usuario (para ver el perfil de otro)
export async function getUserStats(req, res) {
  try {
    const [rows] = await pool.execute(
      `SELECT FLOOR(rating) AS stars, COUNT(*) AS total
       FROM reviews
       WHERE user_id = ?
       GROUP BY FLOOR(rating)
       ORDER BY stars`,
      [req.params.id]
    );
    const stats = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const row of rows) stats[row.stars] = row.total;
    res.json(stats);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
}

// GET /users/:id/reviews-by-rating?stars=3
// Igual que getReviewsByRating pero para cualquier usuario (para ver el perfil de otro)
export async function getUserReviewsByRating(req, res) {
  const stars = parseInt(req.query.stars, 10);
  if (isNaN(stars) || stars < 1 || stars > 5) {
    return res.status(400).json({ error: 'El parametro stars debe ser entre 1 y 5' });
  }
  try {
    const [reviews] = await pool.execute(
      `SELECT m.tmdb_id, m.title, m.poster_url,
              YEAR(m.release_date) AS release_year,
              r.rating
       FROM reviews r
       JOIN movies m ON m.id = r.movie_id
       WHERE r.user_id = ? AND FLOOR(r.rating) = ?
       ORDER BY r.updated_at DESC`,
      [req.params.id, stars]
    );
    res.json(reviews);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
}

// GET /users/me/reviews-by-rating?stars=3 — publico, para ver el perfil de otro usuario
export async function getReviewsByRatingPublic(req, res) {
  const stars = parseInt(req.query.stars, 10);
  if (isNaN(stars) || stars < 1 || stars > 5) {
    return res.status(400).json({ error: 'El parametro stars debe ser entre 1 y 5' });
  }
  try {
    const [reviews] = await pool.execute(
      `SELECT m.tmdb_id, m.title, m.poster_url,
              YEAR(m.release_date) AS release_year,
              r.rating
       FROM reviews r
       JOIN movies m ON m.id = r.movie_id
       WHERE r.user_id = ? AND FLOOR(r.rating) = ?
       ORDER BY r.updated_at DESC`,
      [req.params.id, stars]
    );
    res.json(reviews);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
}