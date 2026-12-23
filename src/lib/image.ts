/** Matches the storage buckets' limit, and the default Server Action body limit. */
export const MAX_IMAGE_BYTES = 1024 * 1024;

export function isJpeg(bytes: Uint8Array): boolean {
  return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

/**
 * Browser only. Crops to the middle and shrinks to the given size, so uploads stay small and location
 * data in the original is dropped. Throws when the file isn't an image the browser can read.
 */
export async function toJpeg(file: File, width: number, height: number): Promise<Blob> {
  const image = await createImageBitmap(file);
  const scale = Math.min(image.width / width, image.height / height);
  const cropWidth = width * scale;
  const cropHeight = height * scale;
  const left = (image.width - cropWidth) / 2;
  const top = (image.height - cropHeight) / 2;
  return draw(image, [left, top, cropWidth, cropHeight], width, height, 0.85);
}

/** Browser only. Like `toJpeg` without cropping: the whole picture, as sharp as fits in an upload. */
export async function shrinkToJpeg(file: File): Promise<Blob> {
  const image = await createImageBitmap(file);
  for (const longest of [2400, 1800, 1300, 900]) {
    const scale = Math.min(1, longest / Math.max(image.width, image.height));
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));
    const jpeg = await draw(image, [0, 0, image.width, image.height], width, height, 0.8);
    // Leaves room for the rest of the form.
    if (jpeg.size <= MAX_IMAGE_BYTES * 0.9) return jpeg;
  }
  throw new Error("The image stays too large");
}

function draw(
  image: ImageBitmap,
  from: [left: number, top: number, width: number, height: number],
  width: number,
  height: number,
  quality: number,
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is unavailable");
  context.fillStyle = "white";
  context.fillRect(0, 0, width, height);
  context.drawImage(image, ...from, 0, 0, width, height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not encode the image"))), "image/jpeg", quality),
  );
}
