import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AppError } from '../utils/apiError.js';

function getRequestId(req: Request): string | undefined {
  const id = (req as Request & { id?: unknown }).id;
  return typeof id === 'string' || typeof id === 'number' ? String(id) : undefined;
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const requestId = getRequestId(req);

  if (err instanceof AppError) {
    if (!err.isOperational) {
      logger.error({ err, requestId, path: req.originalUrl }, 'Non-operational AppError');
    }
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
      ...(requestId ? { requestId } : {}),
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: err.flatten(),
      },
      ...(requestId ? { requestId } : {}),
    });
    return;
  }

  const message =
    err instanceof Error && !env.isProd ? err.message : 'An unexpected internal error occurred';

  logger.error({ err, requestId, path: req.originalUrl }, 'Unhandled request error');

  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message,
    },
    ...(requestId ? { requestId } : {}),
  });
}
