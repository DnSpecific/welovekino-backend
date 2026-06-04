// Es el archivo que arrancar todo. Al ejecutar npm run dev, Node empieza por aquí.
// Crea el servidor Express, verifica que la conexión a MySQL funciona y sincroniza los géneros de TMBD
// Una vez listo, se queda escuchando peticiones en el puerto 3000

import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import routes from './routes/index.js';
import pool from './config/db.js';
import { fetchGenres } from './services/tmdb.service.js';

const app  = express();
const PORT = process.env.PORT ?? 3000;

// ── Middlewares globales ──────────────────────────────
app.use(cors());
app.use(express.json());

// ── Rutas ─────────────────────────────────────────────
// Todas las rutas de la API empiezan por /api (por ejemplo /api/auth/login)
app.use('/api', routes);

// ── Health check ──────────────────────────────────────
// Ruta simple para comprobar que el servidor esta funcionando
app.get('/health', (_req, res) => res.json({ status: 'ok' }));

// ── Arranque ──────────────────────────────────────────
async function start() {
  // Verificar conexión a BD
  await pool.query('SELECT 1');
  console.log('✅ Conexión a MySQL establecida');

  // Sincronizar géneros de TMDB en primer arranque
  await syncGenres();

  app.listen(PORT, () => {
    console.log(`🚀 Servidor corriendo en http://localhost:${PORT}`);
  });
}

// Descarga los generos de peliculas de TMDB y los guarda en nuestra BD
// INSERT IGNORE hace que no falle si el genero ya existe
async function syncGenres() {
  try {
    const genres = await fetchGenres();
    for (const g of genres) {
      await pool.execute(
        'INSERT IGNORE INTO genres (id, name) VALUES (?, ?)',
        [g.id, g.name]
      );
    }
    console.log(`🎬 ${genres.length} géneros sincronizados desde TMDB`);
  } catch (err) {
    console.warn('⚠️  No se pudieron sincronizar los géneros de TMDB:', err.message);
  }
}

// Arrancamos el servidor y si algo falla lo mostramos y cerramos
start().catch((err) => {
  console.error('❌ Error al iniciar el servidor:', err);
  process.exit(1);
});
