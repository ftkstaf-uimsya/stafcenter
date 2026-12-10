import { NextRequest, NextResponse } from "next/server";
import { verifySameOriginRequest } from "@/lib/auth/session";
import { parseMergeWorkbook } from "@/lib/persuratan/excel";
import {
  errorResponseBody,
  PersuratanError,
  requirePage,
  requirePersuratanContext,
} from "@/lib/persuratan/server";

export const dynamic = "force-dynamic";

const MAX_EXCEL_BYTES = 5 * 1024 * 1024;

export async function POST(request: NextRequest) {
  const csrf = verifySameOriginRequest(request);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.error }, { status: 403 });
  }

  try {
    const { session } = await requirePersuratanContext();
    requirePage(session, "persuratan-keluar");
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      throw new PersuratanError("Pilih berkas Excel (.xlsx) terlebih dahulu.", 400);
    }
    if (file.size > MAX_EXCEL_BYTES) {
      throw new PersuratanError("Ukuran berkas Excel maksimal 5 MB.", 400);
    }
    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      throw new PersuratanError("Hanya berkas .xlsx yang didukung.", 400);
    }
    try {
      const parsed = await parseMergeWorkbook(Buffer.from(await file.arrayBuffer()));
      return NextResponse.json(parsed, { status: 200 });
    } catch (error) {
      throw new PersuratanError(
        error instanceof Error ? error.message : "Berkas Excel tidak dapat dibaca.",
        400
      );
    }
  } catch (error) {
    const { body, status } = errorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
