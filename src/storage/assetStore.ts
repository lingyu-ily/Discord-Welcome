import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { AssetCategory, AssetItem } from '../shared/types.js';

const VALID_CATEGORIES = new Set<AssetCategory>(['backgrounds', 'frames']);
const SAFE_FILENAME_RE = /^[a-zA-Z0-9._-]+$/;

function detectImageExtension(buffer: Buffer): '.png' | '.jpg' | '.webp' | null {
  if (buffer.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return '.png';
  }
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return '.jpg';
  }
  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return '.webp';
  }
  return null;
}

export class AssetStore {
  public readonly uploadsDir: string;

  constructor(dataDir: string) {
    this.uploadsDir = path.join(dataDir, 'uploads');
  }

  async init(): Promise<void> {
    await fs.mkdir(path.join(this.uploadsDir, 'backgrounds'), { recursive: true });
    await fs.mkdir(path.join(this.uploadsDir, 'frames'), { recursive: true });
  }

  isValidCategory(category: string): category is AssetCategory {
    return VALID_CATEGORIES.has(category as AssetCategory);
  }

  getCategoryDir(category: AssetCategory): string {
    return path.join(this.uploadsDir, category);
  }

  resolveAssetPath(category: AssetCategory, filename: string | null | undefined): string | null {
    if (!filename) return null;
    if (filename !== path.basename(filename) || !SAFE_FILENAME_RE.test(filename)) {
      return null;
    }
    return path.join(this.getCategoryDir(category), filename);
  }

  async listAssets(category: AssetCategory): Promise<AssetItem[]> {
    const dir = this.getCategoryDir(category);
    await fs.mkdir(dir, { recursive: true });
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const items: AssetItem[] = [];
    for (const entry of entries) {
      if (!entry.isFile() || !SAFE_FILENAME_RE.test(entry.name)) continue;
      const fullPath = path.join(dir, entry.name);
      const stat = await fs.stat(fullPath);
      items.push({
        filename: entry.name,
        url: `/uploads/${category}/${encodeURIComponent(entry.name)}`,
        size: stat.size,
        updatedAt: stat.mtime.toISOString(),
      });
    }
    items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return items;
  }

  async saveAsset(
    category: AssetCategory,
    originalName: string,
    buffer: Buffer,
  ): Promise<AssetItem> {
    const ext = detectImageExtension(buffer);
    if (!ext) {
      throw new Error('僅支援 PNG、JPG 或 WebP 格式的圖片檔案');
    }
    const rawStem = path
      .parse(originalName)
      .name.replace(/[^a-zA-Z0-9_-]/g, '_')
      .replace(/_+/g, '_')
      .slice(0, 32) || 'asset';
    const unique = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const filename = `${rawStem}-${unique}${ext}`;
    const targetPath = path.join(this.getCategoryDir(category), filename);
    await fs.mkdir(this.getCategoryDir(category), { recursive: true });
    await fs.writeFile(targetPath, buffer);
    const stat = await fs.stat(targetPath);
    return {
      filename,
      url: `/uploads/${category}/${encodeURIComponent(filename)}`,
      size: stat.size,
      updatedAt: stat.mtime.toISOString(),
    };
  }

  async deleteAsset(category: AssetCategory, filename: string): Promise<boolean> {
    const resolved = this.resolveAssetPath(category, filename);
    if (!resolved) return false;
    try {
      await fs.unlink(resolved);
      return true;
    } catch (err: unknown) {
      if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
        return false;
      }
      throw err;
    }
  }
}
