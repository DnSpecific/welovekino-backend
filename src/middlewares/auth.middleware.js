import jwt from 'jsonwebtoken';

// Middleware de autenticacion
// Se ejecuta antes de las rutas que requieren que el usuario haya iniciado sesion
// Comprueba que la peticion lleva un token JWT valido en la cabecera Authorization
export function authenticate(req, res, next) {
  const header = req.headers.authorization;

  // El token debe venir en el formato: "Bearer <token>"
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Token requerido' });
  }

  // Extraemos el token quitando el prefijo "Bearer "
  const token = header.split(' ')[1];
  try {
    // Verificamos que el token sea valido y no haya expirado
    // Si es valido, guardamos los datos del usuario en req.user
    // para que los controladores puedan saber quien esta haciendo la peticion
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next(); // token correcto, continuamos con el controlador
  } catch {
    res.status(401).json({ error: 'Token invalido o expirado' });
  }
}