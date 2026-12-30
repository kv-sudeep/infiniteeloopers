import { User } from "lucide-react";

export function StudentAvatar({ photo, small }: { photo?: string | null; small?: boolean }) {
  const size = small ? "h-11 w-11" : "h-14 w-14";
  return photo ? (
    <img src={photo} alt="" className={`${size} shrink-0 rounded-full object-cover`} />
  ) : (
    <div className={`${size} flex shrink-0 items-center justify-center rounded-full bg-muted`}>
      <User className="h-8 w-8 text-muted-foreground" />
    </div>
  );
}

/** Crops to a small square so photos stay a few KB each. */
export async function shrinkPhoto(file: File) {
  const img = await createImageBitmap(file);
  const side = Math.min(img.width, img.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  canvas
    .getContext("2d")!
    .drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 128, 128);
  return canvas.toDataURL("image/jpeg", 0.7);
}
