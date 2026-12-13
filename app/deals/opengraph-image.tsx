import { dealsOgImage } from "@/lib/dealsOgImage";

export const dynamic = "force-dynamic";
export const alt = "Deals cash vs miles | Xalifly";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OGImage() {
  return dealsOgImage("fr");
}
