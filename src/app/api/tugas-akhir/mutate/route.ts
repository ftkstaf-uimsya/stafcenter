import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { verifySameOriginRequest } from "@/lib/auth/session";
import type { BerkasMap } from "@/lib/tugas-akhir/data";
import { STATUS_PENDAFTARAN_LABELS } from "@/lib/tugas-akhir/requirements";
import {
  TA_BUCKET,
  TaError,
  errorResponseBody,
  requireTaContext,
  requireUuid,
  toTaError,
} from "@/lib/tugas-akhir/server";
import { MAX_KOMENTAR, parseMahasiswaInput, parseOptionalText } from "@/lib/tugas-akhir/validate";

export const dynamic = "force-dynamic";

interface MutateBody {
  action?: unknown;
  id?: unknown;
  data?: unknown;
  status?: unknown;
  catatan?: unknown;
}

const KOMENTAR_LENGKAP = "Lengkap";

async function deleteMahasiswa(supabase: SupabaseClient, id: string): Promise<string> {
  const berkasRes = await supabase.from("ta_pendaftaran").select("berkas").eq("mahasiswa_id", id);
  if (berkasRes.error) throw toTaError(berkasRes.error);
  const paths = berkasRes.data.flatMap((row) => Object.values(row.berkas as BerkasMap).map((file) => file.path));

  const { data, error } = await supabase.from("ta_mahasiswa").delete().eq("id", id).select("id");
  if (error) throw toTaError(error);
  if (data.length === 0) throw new TaError("Data mahasiswa tidak ditemukan.", 404);

  if (paths.length > 0) {
    const removal = await supabase.storage.from(TA_BUCKET).remove(paths);
    if (removal.error) return `Data mahasiswa dihapus, tetapi berkasnya gagal dihapus: ${removal.error.message}`;
  }
  return "Data mahasiswa dihapus.";
}

export async function POST(request: NextRequest) {
  const csrf = verifySameOriginRequest(request);
  if (!csrf.ok) return NextResponse.json({ error: csrf.error }, { status: 403 });

  try {
    const body = (await request.json().catch(() => ({}))) as MutateBody;
    const now = new Date().toISOString();

    switch (body.action) {
      case "create_mahasiswa": {
        const { supabase } = await requireTaContext("ta-rekap");
        const { error } = await supabase.from("ta_mahasiswa").insert(parseMahasiswaInput(body.data));
        if (error) throw toTaError(error);
        return NextResponse.json({ message: "Mahasiswa ditambahkan." });
      }

      case "update_mahasiswa": {
        const { supabase } = await requireTaContext("ta-rekap");
        const { data, error } = await supabase
          .from("ta_mahasiswa")
          .update({ ...parseMahasiswaInput(body.data), updated_at: now })
          .eq("id", requireUuid(body.id, "Mahasiswa"))
          .select("id");
        if (error) throw toTaError(error);
        if (data.length === 0) throw new TaError("Data mahasiswa tidak ditemukan.", 404);
        return NextResponse.json({ message: "Data mahasiswa diperbarui." });
      }

      case "delete_mahasiswa": {
        const { supabase } = await requireTaContext("ta-rekap");
        return NextResponse.json({ message: await deleteMahasiswa(supabase, requireUuid(body.id, "Mahasiswa")) });
      }

      case "set_status_pendaftaran": {
        const { session, supabase } = await requireTaContext("ta-pendaftaran");
        const id = requireUuid(body.id, "Pendaftaran");
        const { status } = body;
        if (status !== "lengkap" && status !== "perbaikan") throw new TaError("Status pendaftaran tidak valid.", 400);
        const catatan = parseOptionalText(body.catatan, "Catatan", MAX_KOMENTAR);
        if (status === "perbaikan" && !catatan) {
          throw new TaError("Tulis catatan agar mahasiswa tahu berkas mana yang perlu diperbaiki.", 400);
        }
        const { data, error } = await supabase
          .from("ta_pendaftaran")
          .update({ status, catatan, diperiksa_oleh: session.fullName, diperiksa_at: now })
          .eq("id", id)
          .select("mahasiswa_id")
          .maybeSingle();
        if (error) throw toTaError(error);
        if (!data) throw new TaError("Pendaftaran tidak ditemukan.", 404);
        if (status === "lengkap") {
          const res = await supabase
            .from("ta_mahasiswa")
            .update({ komentar: KOMENTAR_LENGKAP, updated_at: now })
            .eq("id", data.mahasiswa_id)
            // Komentar kosong selalu disimpan null; tulisan staf tidak boleh tertimpa.
            .is("komentar", null);
          if (res.error) throw toTaError(res.error);
        }
        return NextResponse.json({ message: `Pendaftaran ditandai ${STATUS_PENDAFTARAN_LABELS[status]}.` });
      }

      default:
        await requireTaContext();
        throw new TaError("Aksi tidak dikenal.", 400);
    }
  } catch (error) {
    const { body, status } = errorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
