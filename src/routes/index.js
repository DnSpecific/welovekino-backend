import { Router } from 'express';
import upload                                           from '../config/multer.js';
import { authenticate }                                 from '../middlewares/auth.middleware.js';

import { register, login }                              from '../controllers/auth.controller.js';
import { getUser, getUserReviews,
         updateMe, getMyProfile, getMyStats,
         getReviewsByRating, getUserStats,
         getUserReviewsByRating }                       from '../controllers/users.controller.js';
import { search, popular, nowPlaying, getMovie,
         byGenre, recommend }                          from '../controllers/movies.controller.js';
import { getMovieReviews, createReview,
         updateReview, deleteReview }                   from '../controllers/reviews.controller.js';
import { followUser, unfollowUser,
         getFollowers, getFollowing,
         getFollowStatus, searchUsers }                 from '../controllers/follows.controller.js';
import { uploadAvatar }                                 from '../controllers/upload.controller.js';
import { getFeed }                                      from '../controllers/feed.controller.js';

// El Router de Express agrupa todas las rutas de la API
// Las rutas con 'authenticate' requieren que el usuario haya iniciado sesion
// Las que no tienen 'authenticate' son publicas y no necesitan token
const router = Router();

// ── Autenticacion ─────────────────────────────────────
// Rutas para registrarse e iniciar sesion (publicas)
router.post('/auth/register', register);
router.post('/auth/login',    login);

// ── Perfil propio ─────────────────────────────────────
// Rutas del usuario autenticado (requieren token)
router.get  ('/users/me/profile',           authenticate, getMyProfile);
router.post ('/users/me/avatar',            authenticate, upload.single('avatar'), uploadAvatar);
router.get  ('/users/me/stats',             authenticate, getMyStats);
router.get  ('/users/me/reviews-by-rating', authenticate, getReviewsByRating);
router.patch('/users/me',                   authenticate, updateMe);

// ── Busqueda y perfil publico ─────────────────────────
router.get('/users/search',               authenticate, searchUsers); // requiere token para saber si ya seguimos al usuario
router.get('/users/:id',                  getUser);
router.get('/users/:id/reviews',          getUserReviews);
router.get('/users/:id/stats',            getUserStats);
router.get('/users/:id/reviews-by-rating', getUserReviewsByRating);

// ── Follows ───────────────────────────────────────────
router.post  ('/users/:id/follow',        authenticate, followUser);
router.delete('/users/:id/follow',        authenticate, unfollowUser);
router.get   ('/users/:id/followers',     getFollowers);
router.get   ('/users/:id/following',     getFollowing);
router.get   ('/users/:id/follow-status', authenticate, getFollowStatus);

// ── Generos ───────────────────────────────────────────
// Esta ruta esta definida aqui directamente porque es muy sencilla
router.get('/genres', async (req, res) => {
  try {
    const pool = (await import('../config/db.js')).default;
    const [genres] = await pool.execute('SELECT id, name FROM genres ORDER BY name');
    res.json(genres);
  } catch (err) { res.status(500).json({ error: 'Error interno' }); }
});

// ── Peliculas ─────────────────────────────────────────
// Importante: las rutas especificas (search, popular...) van ANTES de /:tmdbId
// para que Express no confunda "search" con un ID de pelicula
router.get('/movies/search',       search);
router.get('/movies/popular',      popular);
router.get('/movies/now-playing',  nowPlaying);
router.get('/movies/genre/:genre', byGenre);
router.get('/movies/recommend',    authenticate, recommend);
router.get('/movies/:tmdbId',      getMovie);

// ── Reviews ───────────────────────────────────────────
router.get   ('/movies/:tmdbId/reviews', getMovieReviews);
router.post  ('/movies/:tmdbId/reviews', authenticate, createReview);
router.patch ('/reviews/:id',            authenticate, updateReview);
router.delete('/reviews/:id',            authenticate, deleteReview);

// ── Feed ──────────────────────────────────────────────
router.get('/feed', authenticate, getFeed);

export default router;