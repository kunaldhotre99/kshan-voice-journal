import { ImageResponse } from "next/og";

export const alt = "Kshan. A minute with the Gita";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "72px 88px",
          background: "linear-gradient(180deg, #f7f1e8 0%, #eadccb 100%)",
          color: "#2a2118",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
          <div
            style={{
              width: 72,
              height: 72,
              borderRadius: 36,
              border: "5px solid #d4652f",
              display: "flex",
              alignItems: "flex-start",
              justifyContent: "center",
              position: "relative",
            }}
          >
            <div
              style={{
                width: 14,
                height: 14,
                borderRadius: 7,
                background: "#d4652f",
                marginTop: -8,
              }}
            />
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 84, letterSpacing: -2, lineHeight: 1 }}>Kshan</div>
            <div style={{ fontSize: 32, color: "#74685c", marginTop: 10 }}>A minute with the Gita</div>
          </div>
        </div>
        <div style={{ marginTop: 48, fontSize: 30, color: "#5c5148", maxWidth: 860, lineHeight: 1.4 }}>
          A daily Bhagavad Gita reflection journal for the day you actually had.
        </div>
      </div>
    ),
    { ...size },
  );
}
