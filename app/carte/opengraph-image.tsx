import { ImageResponse } from "next/og";
import {
  ogWrapper,
  ogTopBar,
  ogBottomBar,
  OG_WIDTH,
  OG_HEIGHT,
} from "@/lib/og-templates";

export const dynamic = "force-dynamic";
export const size = { width: OG_WIDTH, height: OG_HEIGHT };
export const contentType = "image/png";

export default async function Image() {
  return new ImageResponse(
    ogWrapper(
      <>
        {ogTopBar("Carte des destinations")}
        <div
          style={{ display: "flex", flexDirection: "column", position: "relative" }}
        >
          <span
            style={{
              color: "#ffffff",
              fontSize: 64,
              fontWeight: 900,
              lineHeight: 1.1,
              letterSpacing: "-2px",
              marginBottom: 16,
            }}
          >
            Explorez le monde
          </span>
          <span style={{ color: "#a5b4fc", fontSize: 22 }}>
            24 destinations depuis Dakar — miles ou cash ?
          </span>
        </div>
        {ogBottomBar("Carte destinations · Xalifly")}
      </>
    ),
    { width: OG_WIDTH, height: OG_HEIGHT }
  );
}
