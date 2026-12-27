const MAX_WIDTH = 500;
const MAX_HEIGHT = 200;
const MAX_FILE_BYTES = 5 * 1024 * 1024;

export const LOGO_FILE_TYPES = ["image/png", "image/jpeg", "image/webp"];

export async function readLogoFile(file: File): Promise<string> {
  if (!LOGO_FILE_TYPES.includes(file.type)) throw new Error("Choose a PNG, JPG or WebP picture");
  if (file.size > MAX_FILE_BYTES) throw new Error("Choose a picture smaller than 5 MB");

  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("This picture could not be opened");
  });
  const scale = Math.min(1, MAX_WIDTH / bitmap.width, MAX_HEIGHT / bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/png");
}
