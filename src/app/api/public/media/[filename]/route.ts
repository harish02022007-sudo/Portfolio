import { NextResponse } from 'next/server';
import { readFile } from 'fs/promises';
import path from 'path';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';

const CONTENT_TYPES: Record<string, string> = {
  '.gif': 'image/gif',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.mp4': 'video/mp4',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webm': 'video/webm',
  '.webp': 'image/webp',
};

export async function GET(
  _request: Request,
  { params }: { params: { filename: string } }
) {
  const { filename } = params;
  if (!filename || filename !== path.basename(filename) || /[\\/]/.test(filename)) {
    return NextResponse.json({ error: 'Invalid media filename' }, { status: 400 });
  }

  try {
    const media = await db.mediaItem.findFirst({ where: { filename } });
    let fileData: Uint8Array | null = null;
    let contentType = media?.mimeType || CONTENT_TYPES[path.extname(filename).toLowerCase()] || 'application/octet-stream';

    if (media?.url.startsWith('data:')) {
      const dataUrl = /^data:([^;,]+);base64,([\s\S]*)$/.exec(media.url);
      if (dataUrl) {
        contentType = dataUrl[1];
        fileData = Buffer.from(dataUrl[2], 'base64');
      }
    }

    if (!fileData) {
      try {
        fileData = await readFile(path.join(process.cwd(), 'public', 'uploads', filename));
      } catch (error) {
        if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
          return NextResponse.json({ error: 'Media file not found' }, { status: 404 });
        }
        throw error;
      }
    }

    const responseBody = new ArrayBuffer(fileData.byteLength);
    new Uint8Array(responseBody).set(fileData);

    return new NextResponse(responseBody, {
      headers: {
        'Cache-Control': 'public, max-age=31536000, immutable',
        'Content-Disposition': 'inline',
        'Content-Type': contentType,
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    console.error('Media retrieval error:', error);
    return NextResponse.json({ error: 'Failed to retrieve media file' }, { status: 500 });
  }
}
