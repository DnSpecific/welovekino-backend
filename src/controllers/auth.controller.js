import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import pool from '../config/db.js';
 
// Crea una cuenta nueva en la base de datos
// Valida los datos, encripta la contrasena y devuelve un token para entrar directamente
export async function register(req, res) {
  const { username, email, password, bio } = req.body;
 
  // Comprobamos que todos los campos obligatorios esten presentes
  if (!username || !email || !password) {
    return res.status(400).json({ error: 'username, email y password son obligatorios' });
  }
  if (username.length < 3 || username.length > 20) {
    return res.status(400).json({ error: 'El usuario debe tener entre 3 y 20 caracteres' });
  }
  // Solo letras, numeros y guion bajo
  if (!/^[a-zA-Z0-9_]+$/.test(username)) {
    return res.status(400).json({ error: 'El usuario solo puede contener letras, numeros y _' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'El formato del email no es valido' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'La contrasena debe tener al menos 6 caracteres' });
  }
 
  try {
    // Encriptamos la contrasena antes de guardarla — nunca guardamos la contrasena en texto plano
    const password_hash = await bcrypt.hash(password, 10);
    await pool.execute(
      `INSERT INTO users (username, email, password_hash, bio) VALUES (?, ?, ?, ?)`,
      [username, email, password_hash, bio ?? null]
    );
 
    // Recuperamos el usuario recien creado por username para obtener su ID generado por MySQL
    const [[newUser]] = await pool.execute(
      'SELECT id, username, email, bio, avatar_url, created_at FROM users WHERE username = ?',
      [username]
    );
 
    // Creamos el token JWT que usara la app para identificarse en futuras peticiones
    const token = jwt.sign(
      { id: newUser.id, username: newUser.username },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN }
    );
 
    res.status(201).json({ user: newUser, token });
  } catch (err) {
    // ER_DUP_ENTRY significa que el username o email ya existen en la BD
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'El username o email ya esta en uso' });
    }
    console.error(err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
}
 
// Comprueba las credenciales del usuario y devuelve un token si son correctas
export async function login(req, res) {
  const { email, password } = req.body;
 
  if (!email || !password) {
    return res.status(400).json({ error: 'email y password son obligatorios' });
  }
 
  try {
    // Buscamos el usuario por email en la base de datos
    const [[user]] = await pool.execute(
      'SELECT * FROM users WHERE email = ?',
      [email]
    );
 
    // Si no existe el usuario o la contrasena no coincide devolvemos error 401
    // Usamos el mismo mensaje para ambos casos por seguridad
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: 'Credenciales incorrectas' });
    }
 
    // Creamos el token JWT
    const token = jwt.sign(
      { id: user.id, username: user.username },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN }
    );
 
    // Quitamos el hash de la contrasena antes de devolver los datos del usuario
    const { password_hash, ...safeUser } = user;
    res.json({ user: safeUser, token });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
}