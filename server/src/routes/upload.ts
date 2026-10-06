import express from 'express';
import multer from 'multer';
import https from 'https';
import { authenticate } from '../middleware/auth.ts';
import type { AuthRequest } from '../middleware/auth.ts';
import type { Response } from 'express';

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB max
});

// Direct HTTP/1.1 HTTPS upload to Supabase Storage REST API
// Bypasses Node 26 undici HTTP/2 session bug (ERR_HTTP2_INVALID_SESSION / bad record mac)
function uploadDirectHttps(
  supabaseUrl: string,
  serviceKey: string,
  bucketName: string,
  filePath: string,
  buffer: Buffer,
  contentType: string
): Promise<{ status: number; data?: any; error?: string }> {
  return new Promise((resolve) => {
    try {
      const url = new URL(`${supabaseUrl}/storage/v1/object/${bucketName}/${encodeURIComponent(filePath).replace(/%2F/g, '/')}`);

      const req = https.request(
        {
          hostname: url.hostname,
          port: url.port || 443,
          path: url.pathname,
          method: 'POST',
          headers: {
            Authorization: `Bearer ${serviceKey}`,
            apikey: serviceKey,
            'Content-Type': contentType || 'application/octet-stream',
            'Content-Length': buffer.length,
            'x-upsert': 'true',
            'Cache-Control': '3600',
            Connection: 'close', // Enforces fresh, clean TLS HTTP/1.1 connection
          },
          timeout: 30000,
        },
        (res) => {
          let body = '';
          res.on('data', (chunk) => {
            body += chunk;
          });
          res.on('end', () => {
            if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
              resolve({ status: res.statusCode, data: body });
            } else {
              resolve({
                status: res.statusCode || 500,
                error: body || `Upload failed with status code ${res.statusCode}`,
              });
            }
          });
        }
      );

      req.on('error', (err) => {
        resolve({ status: 500, error: err.message });
      });

      req.on('timeout', () => {
        req.destroy();
        resolve({ status: 408, error: 'Upload request timed out' });
      });

      req.write(buffer);
      req.end();
    } catch (e: any) {
      resolve({ status: 500, error: e?.message || 'Failed to initiate HTTPS request' });
    }
  });
}

router.post(
  '/',
  authenticate,
  upload.single('file'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No file uploaded' });
        return;
      }

      const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
      const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
      const bucketName = process.env.SUPABASE_BUCKET_NAME || 'chat-web-app';

      if (!supabaseUrl || !serviceRoleKey) {
        res.status(500).json({ error: 'Supabase configuration is missing on server' });
        return;
      }

      const folder = (req.body.folder as string) || 'attachments';
      const timestamp = Date.now();
      const sanitizedName = file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_');
      const filePath = `${folder}/${timestamp}_${sanitizedName}`;

      // Upload via clean HTTP/1.1 TLS connection
      const result = await uploadDirectHttps(
        supabaseUrl,
        serviceRoleKey,
        bucketName,
        filePath,
        file.buffer,
        file.mimetype
      );

      if (result.error) {
        console.error('Direct HTTPS Supabase upload error:', result.error);
        res.status(result.status || 500).json({ error: result.error });
        return;
      }

      // Generate public URL
      const publicUrl = `${supabaseUrl}/storage/v1/object/public/${bucketName}/${filePath}`;

      res.json({
        publicUrl,
        fileName: file.originalname,
        fileSize: file.size,
        contentType: file.mimetype,
      });
    } catch (error: any) {
      console.error('Upload endpoint error:', error);
      res.status(500).json({ error: error?.message || 'Upload failed' });
    }
  }
);

export default router;
