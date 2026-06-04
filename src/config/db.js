import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

// Creamos un pool de conexiones a MySQL
// Un pool mantiene varias conexiones abiertas y las reutiliza entre peticiones
// Es mas eficiente que abrir y cerrar una conexion nueva por cada peticion
const pool = mysql.createPool({
  host:     process.env.DB_HOST,
  port:     process.env.DB_PORT,
  user:     process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true, // espera si todas las conexiones estan ocupadas
  connectionLimit:    10,   // maximo 10 conexiones simultaneas
  queueLimit:         0,    // sin limite de peticiones en espera
});

export default pool;