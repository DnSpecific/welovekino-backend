import cloudinary from '../config/cloudinary.js';
import pool from '../config/db.js';

// POST /api/users/me/avatar
// Recibe una imagen del dispositivo, la sube a Cloudinary y guarda la URL en la BD
// La imagen llega en formato multipart/form-data (como un formulario web con archivo adjunto)
export async function uploadAvatar(req, res) {
  if (!req.file) {
    return res.status(400).json({ error: 'No se ha enviado ninguna imagen' });
  }

  try {
    // Subimos la imagen a Cloudinary usando un stream (envio en fragmentos)
    // Usamos el ID del usuario como nombre de archivo para que cada subida
    // sobreescriba la anterior en lugar de crear archivos nuevos
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder:         'welovekino/avatars',
          public_id:      `user_${req.user.id}`,
          overwrite:      true,
          // Recortamos la imagen a 400x400 centrandola en la cara si la detecta
          transformation: [{ width: 400, height: 400, crop: 'fill', gravity: 'face' }],
        },
        (error, result) => {
          if (error) reject(error);
          else resolve(result);
        }
      );
      stream.end(req.file.buffer); // enviamos los bytes de la imagen
    });

    // Guardamos la URL de la imagen en la base de datos
    await pool.execute(
      'UPDATE users SET avatar_url = ? WHERE id = ?',
      [result.secure_url, req.user.id]
    );

    // Devolvemos la URL para que la app la muestre inmediatamente
    res.json({ avatar_url: result.secure_url });
  } catch (err) {
    console.error('Error subiendo avatar:', err);
    res.status(500).json({ error: 'Error al subir la imagen' });
  }
}