import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#f4efe6",
        }}
      >
        <div
          style={{
            width: 108,
            height: 108,
            borderRadius: 54,
            border: "8px solid #d4652f",
            display: "flex",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              width: 18,
              height: 18,
              borderRadius: 9,
              background: "#d4652f",
              marginTop: -10,
            }}
          />
        </div>
      </div>
    ),
    { ...size },
  );
}
