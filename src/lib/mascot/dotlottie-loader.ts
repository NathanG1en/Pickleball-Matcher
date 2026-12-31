/**
 * Zero-dependency dotLottie (.lottie) ZIP unpacker using the Web Streams
 * `DecompressionStream("deflate-raw")` API, with per-URL promise caching.
 */

const ZIP_LOCAL_HEADER_SIG = 0x04034b50;
const ZIP_CENTRAL_DIR_SIG = 0x02014b50;
const ZIP_EOCD_SIG = 0x06054b50;

interface ZipEntry {
  name: string;
  compressionMethod: number;
  compressedSize: number;
  localHeaderOffset: number;
}

function findEocdOffset(view: DataView): number {
  const minOffset = Math.max(0, view.byteLength - 65557);
  for (let i = view.byteLength - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === ZIP_EOCD_SIG) return i;
  }
  return -1;
}

function parseZipEntries(buffer: ArrayBuffer): Map<string, ZipEntry> {
  const view = new DataView(buffer);
  const decoder = new TextDecoder();
  const entries = new Map<string, ZipEntry>();
  const eocdOffset = findEocdOffset(view);
  if (eocdOffset === -1) {
    throw new Error("Invalid .lottie archive: missing ZIP end-of-central-directory");
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  let ptr = view.getUint32(eocdOffset + 16, true);

  for (let i = 0; i < totalEntries; i++) {
    if (view.getUint32(ptr, true) !== ZIP_CENTRAL_DIR_SIG) {
      throw new Error("Invalid .lottie archive: corrupted central directory");
    }
    const compressionMethod = view.getUint16(ptr + 10, true);
    const compressedSize = view.getUint32(ptr + 20, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localHeaderOffset = view.getUint32(ptr + 42, true);
    const name = decoder.decode(new Uint8Array(buffer, ptr + 46, nameLen));

    entries.set(name, { name, compressionMethod, compressedSize, localHeaderOffset });
    ptr += 46 + nameLen + extraLen + commentLen;
  }

  return entries;
}

async function readZipEntryText(buffer: ArrayBuffer, entry: ZipEntry): Promise<string> {
  const view = new DataView(buffer);
  const lh = entry.localHeaderOffset;
  if (view.getUint32(lh, true) !== ZIP_LOCAL_HEADER_SIG) {
    throw new Error(`Invalid .lottie entry header for ${entry.name}`);
  }
  const nameLen = view.getUint16(lh + 26, true);
  const extraLen = view.getUint16(lh + 28, true);
  const dataOffset = lh + 30 + nameLen + extraLen;
  const compressed = new Uint8Array(buffer, dataOffset, entry.compressedSize);

  if (entry.compressionMethod === 0) {
    return new TextDecoder().decode(compressed);
  }
  if (entry.compressionMethod !== 8) {
    throw new Error(`Unsupported .lottie compression method: ${entry.compressionMethod}`);
  }

  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  const inflated = await new Response(stream).arrayBuffer();
  return new TextDecoder().decode(inflated);
}

/** Extracts the primary Lottie JSON animation object from a `.lottie` archive buffer. */
export async function extractLottieFromDotLottie(buffer: ArrayBuffer): Promise<Record<string, unknown>> {
  const entries = parseZipEntries(buffer);
  let targetPath: string | null = null;

  const manifestEntry = entries.get("manifest.json");
  if (manifestEntry) {
    const manifestText = await readZipEntryText(buffer, manifestEntry);
    const manifest = JSON.parse(manifestText) as { animations?: Array<{ id?: string }> };
    const firstId = manifest.animations?.[0]?.id;
    if (firstId && entries.has(`animations/${firstId}.json`)) {
      targetPath = `animations/${firstId}.json`;
    }
  }

  if (!targetPath) {
    for (const name of entries.keys()) {
      if (name.startsWith("animations/") && name.endsWith(".json")) {
        targetPath = name;
        break;
      }
    }
  }

  if (!targetPath) {
    throw new Error("Invalid .lottie archive: no animation JSON found");
  }

  const entry = entries.get(targetPath)!;
  const jsonText = await readZipEntryText(buffer, entry);
  return JSON.parse(jsonText) as Record<string, unknown>;
}

const dotLottieCache = new Map<string, Promise<Record<string, unknown>>>();

/** Fetches and caches a `.lottie` animation by URL. */
export function loadDotLottie(url: string): Promise<Record<string, unknown>> {
  const cached = dotLottieCache.get(url);
  if (cached) return cached;

  const promise = fetch(url)
    .then((res) => {
      if (!res.ok) throw new Error(`Failed to fetch ${url} (${res.status})`);
      return res.arrayBuffer();
    })
    .then((buf) => extractLottieFromDotLottie(buf))
    .catch((err) => {
      dotLottieCache.delete(url);
      throw err;
    });

  dotLottieCache.set(url, promise);
  return promise;
}
