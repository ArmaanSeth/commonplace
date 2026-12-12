import { ImageResponse } from "next/og";

export const dynamicParams = false;
export const generateStaticParams = () => [{ size: "192" }, { size: "512" }];

export async function GET(_request: Request, { params }: { params: Promise<{ size: string }> }) {
  const size = Number((await params).size);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#572952", color: "#ffffff", fontSize: size * 0.5 }}>
        C
      </div>
    ),
    { width: size, height: size },
  );
}
