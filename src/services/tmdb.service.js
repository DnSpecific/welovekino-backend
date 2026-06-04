import dotenv from 'dotenv';
dotenv.config();

// URL base y clave de la API de TMDB, leidas del archivo .env
const BASE_URL = process.env.TMDB_BASE_URL;
const API_KEY  = process.env.TMDB_API_KEY;

// Funcion interna que hace todas las peticiones a TMDB
// Anade automaticamente la API key y el idioma espanol a cada peticion
async function tmdbFetch(path, params = {}) {
  const url = new URL(`${BASE_URL}${path}`);
  url.searchParams.set('api_key', API_KEY);
  url.searchParams.set('language', 'es-ES'); // respuestas en espanol
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  const res = await fetch(url.toString());
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.status_message ?? `TMDB error ${res.status}`);
  }
  return res.json();
}

// Devuelve la lista de todos los generos de peliculas de TMDB
// Se usa al arrancar el servidor para sincronizarlos en nuestra BD
export async function fetchGenres() {
  const data = await tmdbFetch('/genre/movie/list');
  return data.genres;
}

// Busca peliculas por titulo
export async function searchMovies(query, page = 1) {
  return tmdbFetch('/search/movie', { query, page });
}

// Devuelve los datos generales de una pelicula por su ID de TMDB
export async function fetchMovieById(tmdbId) {
  return tmdbFetch(`/movie/${tmdbId}`);
}

// Devuelve los creditos de una pelicula: actores, directores, guionistas...
export async function fetchMovieCredits(tmdbId) {
  return tmdbFetch(`/movie/${tmdbId}/credits`);
}

// Devuelve las fechas de estreno y clasificacion por edades de una pelicula
// No usamos el parametro language aqui porque la clasificacion no se traduce
export async function fetchMovieReleaseDates(tmdbId) {
  const url = new URL(`${BASE_URL}/movie/${tmdbId}/release_dates`);
  url.searchParams.set('api_key', API_KEY);
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`TMDB error ${res.status}`);
  return res.json();
}

// Devuelve las peliculas mas populares del momento
export async function fetchPopularMovies(page = 1, region = 'ES') {
  return tmdbFetch('/movie/popular', { page, region });
}

// Devuelve las peliculas que estan actualmente en cines
export async function fetchNowPlaying(page = 1, region = 'ES') {
  return tmdbFetch('/movie/now_playing', { page, region });
}

// Devuelve peliculas populares de un genero concreto
// Solo incluye peliculas con al menos 100 votos para evitar resultados poco conocidos
export async function fetchMoviesByGenre(genreId, page = 1, region = 'ES') {
  return tmdbFetch('/discover/movie', {
    with_genres:       genreId,
    page,
    region,
    sort_by:           'popularity.desc',
    'vote_count.gte':  100,
  });
}