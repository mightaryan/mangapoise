import type { IncomingMessage, ServerResponse } from 'node:http';
import { app } from './app.ts';

export default function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    const rawUrl = req.url || '/';
    const qIdx = rawUrl.indexOf('?');
    const pathOnly = qIdx >= 0 ? rawUrl.slice(0, qIdx) : rawUrl;
    const params = new URLSearchParams(qIdx >= 0 ? rawUrl.slice(qIdx + 1) : '');
    const vp = params.get('__vp');
    if (vp !== null) {
      params.delete('__vp');
      const cleanQs = params.toString();
      if (pathOnly === '/api' || pathOnly === '/api/' || pathOnly.startsWith('/api/index')) {
        req.url = `/api/${vp}${cleanQs ? `?${cleanQs}` : ''}`;
      } else {
        req.url = `${pathOnly}${cleanQs ? `?${cleanQs}` : ''}`;
      }
    }
    return app(req as any, res as any);
  } catch (err: any) {
    console.error('[Vercel API Handler Error]', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: err?.message || 'Internal server error' }));
    }
  }
}
