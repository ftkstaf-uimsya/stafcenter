import { NextResponse } from "next/server";
import {
  errorResponseBody,
  getLinkedOfficialId,
  hasAnyPersuratanAccess,
  PERSURATAN_BUCKET,
  PersuratanError,
  requirePersuratanContext,
  toPersuratanError,
} from "@/lib/persuratan/server";
import type {
  OfficialIdLabel,
  PersuratanData,
  PersuratanSettings,
  SuratBatch,
  SuratDokumen,
  SuratKlasifikasi,
  SuratSigner,
  SuratTemplate,
} from "@/types/persuratan";

export const dynamic = "force-dynamic";

const KOP_URL_TTL_SECONDS = 3600;

interface OfficialRow {
  id: string;
  full_name: string;
  position_title: string;
  id_label: OfficialIdLabel | null;
  id_number: string | null;
}

interface LinkedAccountRow {
  id: string;
  full_name: string;
  official_id: string | null;
}

export async function GET() {
  try {
    const { session, supabase } = await requirePersuratanContext();
    if (!hasAnyPersuratanAccess(session)) {
      throw new PersuratanError("Akun Anda tidak memiliki akses ke menu Persuratan.", 403);
    }

    const [
      officialId,
      settingsRes,
      klasifikasiRes,
      templateRes,
      officialsRes,
      linkedRes,
      batchRes,
      dokumenRes,
    ] = await Promise.all([
      getLinkedOfficialId(supabase, session.id),
      supabase.from("persuratan_settings").select("*").eq("id", 1).maybeSingle(),
      supabase.from("surat_klasifikasi").select("*").order("kode"),
      supabase.from("surat_template").select("*").order("nama"),
      supabase
        .from("campus_officials")
        .select("id, full_name, position_title, id_label, id_number")
        .eq("is_active", true)
        .order("full_name"),
      supabase
        .from("staff_accounts")
        .select("id, full_name, official_id")
        .not("official_id", "is", null),
      supabase.from("surat_batch").select("*").order("created_at", { ascending: false }),
      supabase
        .from("surat_dokumen")
        .select("*")
        .eq("jenis", "keluar")
        .order("created_at", { ascending: false }),
    ]);

    for (const res of [settingsRes, klasifikasiRes, templateRes, officialsRes, linkedRes, batchRes, dokumenRes]) {
      if (res.error) throw toPersuratanError(res.error);
    }
    if (!settingsRes.data) {
      throw new PersuratanError(
        "Pengaturan persuratan belum ada. Jalankan ulang migrasi supabase/migrations/014_persuratan.sql.",
        503
      );
    }

    const linkedByOfficial = new Map<string, LinkedAccountRow>();
    for (const account of (linkedRes.data || []) as LinkedAccountRow[]) {
      if (account.official_id) linkedByOfficial.set(account.official_id, account);
    }

    const signers: SuratSigner[] = ((officialsRes.data || []) as OfficialRow[]).map((row) => {
      const linked = linkedByOfficial.get(row.id);
      return {
        official_id: row.id,
        full_name: row.full_name,
        position_title: row.position_title,
        id_label: row.id_label,
        id_number: row.id_number,
        linked_staff_id: linked?.id ?? null,
        linked_staff_name: linked?.full_name ?? null,
      };
    });

    const settings = settingsRes.data as PersuratanSettings;
    let kopImageUrl: string | null = null;
    if (settings.kop_image_path) {
      const { data } = await supabase.storage
        .from(PERSURATAN_BUCKET)
        .createSignedUrl(settings.kop_image_path, KOP_URL_TTL_SECONDS);
      kopImageUrl = data?.signedUrl ?? null;
    }

    const payload: PersuratanData = {
      viewer: {
        staffId: session.id,
        officialId,
        isMasterAdmin: session.role === "master_admin",
      },
      settings,
      kopImageUrl,
      klasifikasi: (klasifikasiRes.data || []) as SuratKlasifikasi[],
      templates: (templateRes.data || []) as SuratTemplate[],
      signers,
      batches: (batchRes.data || []) as SuratBatch[],
      dokumen: (dokumenRes.data || []) as SuratDokumen[],
    };
    return NextResponse.json(payload, { status: 200 });
  } catch (error) {
    const { body, status } = errorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
