import multer from 'multer';

// Multer es la libreria que gestiona la subida de archivos en Express
// Configuramos que las imagenes se guarden en memoria (buffer) en lugar de en disco
// para pasarlas directamente a Cloudinary sin necesidad de guardarlas temporalmente
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // maximo 5 MB por imagen
  fileFilter: (_req, file, cb) => {
    // Solo aceptamos archivos de imagen (jpg, png, etc.)
    if (file.mimetype.startsWith('image/')) {
      cb(null, true); // archivo valido, lo aceptamos
    } else {
      cb(new Error('Solo se permiten imagenes')); // rechazamos el archivo
    }
  },
});

export default upload;