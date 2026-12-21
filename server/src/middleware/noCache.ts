import type { RequestHandler } from 'express';

export const noCache: RequestHandler = (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  // Express can still return 304 for matching validators unless they are ignored.
  delete req.headers['if-none-match'];
  delete req.headers['if-modified-since'];
  next();
};
