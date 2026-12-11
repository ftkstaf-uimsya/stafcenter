import { NextRequest, NextResponse } from "next/server";
import { verifySameOriginRequest } from "@/lib/auth/session";
import { endStudentSession } from "@/lib/tugas-akhir/student-session";

export async function POST(request: NextRequest) {
  const csrf = verifySameOriginRequest(request);
  if (!csrf.ok) return NextResponse.json({ error: csrf.error }, { status: 403 });
  await endStudentSession();
  return NextResponse.json({ ok: true });
}
