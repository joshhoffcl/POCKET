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
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is unavailable");
  context.fillStyle = "white";
  context.fillRect(0, 0, width, height);
  const cropWidth = width * scale;
  const cropHeight = height * scale;
  const left = (image.width - cropWidth) / 2;
  const top = (image.height - cropHeight) / 2;
  context.drawImage(image, left, top, cropWidth, cropHeight, 0, 0, width, height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not encode the image"))), "image/jpeg", 0.85),
  );
}
