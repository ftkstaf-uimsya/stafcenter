import { NextRequest, NextResponse } from "next/server";
import { verifySameOriginRequest } from "@/lib/auth/session";
import { assertPeriod, findDokumen, syncFromJadwal } from "@/lib/rekap-perangkat/data";
import { DOC_LABELS, isDocType } from "@/lib/rekap-perangkat/perangkat";
import {
  PERANGKAT_BUCKET,
  PerangkatError,
  errorResponseBody,
  requirePerangkatContext,
  requireUuid,
  toPerangkatError,
  todayJakarta,
} from "@/lib/rekap-perangkat/server";
import type { PerangkatDocType } from "@/types/rekap-perangkat";

export const dynamic = "force-dynamic";

const MAX_NOTE = 500;

interface MutateBody {
  action?: unknown;
  period?: unknown;
  id?: unknown;
  doc_type?: unknown;
  is_required?: unknown;
  note?: unknown;
}

function requireDocType(value: unknown): PerangkatDocType {
  if (!isDocType(value)) throw new PerangkatError("Jenis dokumen tidak dikenal.", 400);
  return value;
}

export async function POST(request: NextRequest) {
  const csrf = verifySameOriginRequest(request);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.error }, { status: 403 });
  }

  try {
    const { session, supabase } = await requirePerangkatContext();
    const body = (await request.json().catch(() => ({}))) as MutateBody;
    const now = new Date().toISOString();

    switch (body.action) {
      case "sync_from_jadwal": {
        const added = await syncFromJadwal(supabase, assertPeriod(body.period));
        return NextResponse.json({
          message: added > 0 ? `${added} baris baru dari jadwal ditambahkan ke rekap.` : "Rekap sudah sesuai dengan jadwal.",
        });
      }

      case "update_pengampu": {
        const id = requireUuid(body.id, "Baris rekap");
        if (typeof body.is_required !== "boolean") throw new PerangkatError("Status wajib tidak valid.", 400);
        const note = typeof body.note === "string" ? body.note.replace(/\s+/g, " ").trim().slice(0, MAX_NOTE) : "";
        const res = await supabase
          .from("perangkat_pengampu")
          .update({ is_required: body.is_required, note: note || null, updated_at: now })
          .eq("id", id)
          .select("id");
        if (res.error) throw toPerangkatError(res.error);
        if ((res.data || []).length === 0) throw new PerangkatError("Baris rekap tidak ditemukan.", 404);
        return NextResponse.json({ message: "Baris rekap diperbarui." });
      }

      case "mark_document": {
        const pengampuId = requireUuid(body.id, "Baris rekap");
        const docType = requireDocType(body.doc_type);
        // ignoreDuplicates: centang ulang tidak menimpa tanggal atau berkas yang sudah tercatat.
        const { error } = await supabase.from("perangkat_dokumen").upsert(
          { pengampu_id: pengampuId, doc_type: docType, submitted_on: todayJakarta(), recorded_by: session.fullName },
          { onConflict: "pengampu_id,doc_type", ignoreDuplicates: true }
        );
        if (error) throw toPerangkatError(error);
        return NextResponse.json({ message: `${DOC_LABELS[docType]} dicatat terkumpul.` });
      }

      case "unmark_document": {
        const pengampuId = requireUuid(body.id, "Baris rekap");
        const docType = requireDocType(body.doc_type);
        const existing = await findDokumen(supabase, pengampuId, docType);
        if (!existing) throw new PerangkatError("Dokumen ini memang belum tercatat.", 404);
        const { error } = await supabase.from("perangkat_dokumen").delete().eq("id", existing.id);
        if (error) throw toPerangkatError(error);
        if (existing.file_path) {
          const removal = await supabase.storage.from(PERANGKAT_BUCKET).remove([existing.file_path]);
          if (removal.error) {
            return NextResponse.json({
              message: `${DOC_LABELS[docType]} dibatalkan, tetapi berkas lama gagal dihapus dari penyimpanan: ${removal.error.message}`,
            });
          }
        }
        return NextResponse.json({ message: `${DOC_LABELS[docType]} dibatalkan (kembali berstatus belum).` });
      }

      default:
        throw new PerangkatError("Aksi tidak dikenal.", 400);
    }
  } catch (error) {
    const { body, status } = errorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
