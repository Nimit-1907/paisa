import { ImageResponse } from "next/og";

import { MarkSvg } from "@/components/shared/brand-mark";
import { BRAND } from "@/lib/brand";

/** Every icon the manifest and the head link to, by file name. */
const FILES: Record<
  string,
  { size: number; scale?: number; square?: boolean }
> = {
  "favicon-48.png": { size: 48 },
  "icon-192.png": { size: 192 },
  "icon-512.png": { size: 512 },
  // Android crops these to its own shape: full bleed, and the mark inside
  // the middle 80% that is always kept.
  "icon-maskable-192.png": { size: 192, scale: 0.8, square: true },
  "icon-maskable-512.png": { size: 512, scale: 0.8, square: true },
  // iOS rounds the corners itself, and paints any gap it is given black.
  "apple-touch-icon.png": { size: 180, square: true },
};

/** Drawn once, at build time, and served as files from then on. */
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(FILES).map((file) => ({ file }));
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ file: string }> },
) {
  const { file } = await params;
  const icon = Object.hasOwn(FILES, file) ? FILES[file] : undefined;
  if (!icon) return new Response("Not found", { status: 404 });

  return new ImageResponse(
    <MarkSvg {...icon} fill={BRAND.fill} on={BRAND.on} />,
    { width: icon.size, height: icon.size },
  );
}
