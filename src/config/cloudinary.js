import { v2 as cloudinary } from 'cloudinary';
import dotenv from 'dotenv';
dotenv.config();

// Configuramos Cloudinary con las credenciales del archivo .env
// Cloudinary es el servicio externo donde guardamos las fotos de perfil
// Las credenciales se obtienen desde el Dashboard de cloudinary.com
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key:    process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

export default cloudinary;