import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/lib/auth/server";

export async function GET(request: NextRequest) {
  const user = await getServerSessionUser(request);
  return NextResponse.json(
    { data: user ? { user } : null },
    {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}
