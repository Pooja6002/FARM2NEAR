import multer from 'multer';
import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { getLocalUploadPath, storeUploadedFile } from '../../services/storage.service.js';
import { AppError } from '../../utils/apiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export const uploadsRouter = Router();

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
});

const docUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
});

uploadsRouter.post(
  '/image',
  requireAuth,
  imageUpload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      throw new AppError(400, 'FILE_REQUIRED', 'Please attach an image file under field "file"');
    }
    const stored = await storeUploadedFile(req.file.buffer, 'image', 'products');
    res.status(201).json({ success: true, data: stored });
  }),
);

uploadsRouter.post(
  '/document',
  requireAuth,
  docUpload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      throw new AppError(400, 'FILE_REQUIRED', 'Please attach a document under field "file"');
    }
    const stored = await storeUploadedFile(req.file.buffer, 'document', 'verification');
    res.status(201).json({ success: true, data: stored });
  }),
);

// Serves dev-local uploaded files ONLY outside production (never pretends Cloudinary uploaded).
uploadsRouter.get(
  '/dev/:filename',
  asyncHandler(async (req, res) => {
    const fullPath = getLocalUploadPath(req.params.filename);
    if (!fullPath) {
      throw new AppError(404, 'FILE_NOT_FOUND', 'File not found');
    }
    // Block direct unauthenticated serving of verification documents
    if (req.params.filename.startsWith('document-')) {
      throw new AppError(403, 'FORBIDDEN', 'Verification documents require authenticated access');
    }
    res.sendFile(fullPath, (err) => {
      if (err) {
        res.status(404).json({
          success: false,
          error: { code: 'FILE_NOT_FOUND', message: 'File not found' },
        });
      }
    });
  }),
);
