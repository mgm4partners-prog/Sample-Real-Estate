import { Router, type Request, type Response } from 'express';
import { asyncHandler } from '../../lib/asyncHandler';
import { HttpError } from '../../lib/httpError';
import { logger } from '../../lib/logger';
import { authenticate } from '../../middleware/authenticate';
import { uploadLimiter } from '../../middleware/rateLimiters';
import { imageUpload, publicUrlFor, verifyStoredImage } from './uploads.service';

const router = Router();

/** POST /uploads/image — multipart field "file" -> { url } */
router.post(
  '/image',
  authenticate,
  uploadLimiter,
  imageUpload.single('file'),
  asyncHandler(async (req: Request, res: Response<{ url: string }>) => {
    const file = req.file;
    if (!file) throw HttpError.badRequest('No file uploaded; send the image in a multipart field named "file"');
    await verifyStoredImage(file);
    logger.info({ userId: req.user?.id, file: file.filename, size: file.size }, 'image uploaded');
    res.status(201).json({ url: publicUrlFor(file.filename) });
  }),
);

export default router;
