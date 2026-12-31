import { ImageResponse } from "next/og";

/** The brand mark drawn at any size: gold letters on navy. */
export function appIcon(size: number) {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#0a1633",
          color: "#c9a24b",
          fontSize: size * 0.34,
          fontWeight: 700,
        }}
      >
        dMb
      </div>
    ),
    { width: size, height: size },
  );
}
