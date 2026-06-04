import pool from '../config/db.js';

// POST /users/:id/follow
// El usuario autenticado empieza a seguir al usuario con el ID indicado
export async function followUser(req, res) {
  const followingId = req.params.id;

  if (followingId === req.user.id) {
    return res.status(400).json({ error: 'No puedes seguirte a ti mismo' });
  }

  try {
    await pool.execute(
      'INSERT INTO follows (follower_id, following_id) VALUES (?, ?)',
      [req.user.id, followingId]
    );
    res.status(201).json({ message: 'Siguiendo al usuario' });
  } catch (err) {
    // ER_DUP_ENTRY significa que ya seguia a ese usuario
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Ya sigues a este usuario' });
    }
    console.error(err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
}

// DELETE /users/:id/follow
// El usuario autenticado deja de seguir al usuario con el ID indicado
export async function unfollowUser(req, res) {
  try {
    const [result] = await pool.execute(
      'DELETE FROM follows WHERE follower_id = ? AND following_id = ?',
      [req.user.id, req.params.id]
    );
    // Si no se borro ninguna fila es que no lo seguia
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'No sigues a este usuario' });
    }
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
}

// GET /users/:id/followers
// Devuelve la lista de usuarios que siguen al usuario con el ID indicado
export async function getFollowers(req, res) {
  try {
    const [followers] = await pool.execute(
      `SELECT u.id, u.username, u.avatar_url
       FROM follows f
       JOIN users u ON u.id = f.follower_id
       WHERE f.following_id = ?
       ORDER BY f.created_at DESC`,
      [req.params.id]
    );
    res.json(followers);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
}

// GET /users/:id/following
// Devuelve la lista de usuarios a los que sigue el usuario con el ID indicado
export async function getFollowing(req, res) {
  try {
    const [following] = await pool.execute(
      `SELECT u.id, u.username, u.avatar_url
       FROM follows f
       JOIN users u ON u.id = f.following_id
       WHERE f.follower_id = ?
       ORDER BY f.created_at DESC`,
      [req.params.id]
    );
    res.json(following);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
}

// GET /users/:id/follow-status
// Comprueba si el usuario autenticado sigue al usuario con el ID indicado
// Devuelve { following: true } o { following: false }
export async function getFollowStatus(req, res) {
  try {
    const [[row]] = await pool.execute(
      'SELECT id FROM follows WHERE follower_id = ? AND following_id = ?',
      [req.user.id, req.params.id]
    );
    // !! convierte el valor a booleano: si existe la fila devuelve true, si no false
    res.json({ following: !!row });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
}

// GET /users/search?q=
// Busca usuarios cuyo nombre contenga el texto buscado
// Incluye si el usuario autenticado sigue a cada resultado o no
export async function searchUsers(req, res) {
  const { q } = req.query;
  if (!q) return res.status(400).json({ error: 'El parametro q es obligatorio' });

  try {
    const [users] = await pool.execute(
      `SELECT u.id, u.username, u.avatar_url,
              EXISTS (
                SELECT 1 FROM follows
                WHERE follower_id = ? AND following_id = u.id
              ) AS is_following
       FROM users u
       WHERE u.username LIKE ?
         AND u.id != ?
       LIMIT 20`,
      [req.user.id, `%${q}%`, req.user.id]
    );
    res.json(users);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
}