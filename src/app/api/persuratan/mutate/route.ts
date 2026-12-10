import { NextRequest, NextResponse } from "next/server";
import { verifySameOriginRequest } from "@/lib/auth/session";
import { approveSurat, returnSurat, revokeSurat } from "@/lib/persuratan/actions/approval";
import {
  deleteKlasifikasi,
  deleteTemplate,
  updateSettings,
  updateSigner,
  upsertKlasifikasi,
  upsertTemplate,
} from "@/lib/persuratan/actions/master-data";
import {
  archiveSurat,
  createBatch,
  createRevision,
  createSurat,
  deleteSurat,
  submitSurat,
  updateSurat,
} from "@/lib/persuratan/actions/surat";
import {
  errorResponseBody,
  getRequestOrigin,
  PersuratanError,
  requirePersuratanContext,
} from "@/lib/persuratan/server";

export const dynamic = "force-dynamic";

type PersuratanMutation =
  | { action: "upsert_klasifikasi"; id?: string; data: unknown }
  | { action: "delete_klasifikasi"; id: string }
  | { action: "upsert_template"; id?: string; data: unknown }
  | { action: "delete_template"; id: string }
  | { action: "update_settings"; data: unknown }
  | { action: "update_signer"; officialId: string; data: unknown }
  | { action: "create_surat"; data: unknown }
  | { action: "update_surat"; id: string; data: unknown }
  | { action: "delete_surat"; id: string }
  | { action: "submit_surat"; ids: string[] }
  | { action: "archive_surat"; id: string }
  | { action: "create_revision"; id: string }
  | { action: "create_batch"; data: unknown }
  | { action: "approve_surat"; ids: string[] }
  | { action: "return_surat"; id: string; catatan: string }
  | { action: "revoke_surat"; id: string; reason: string };

function parseBody(raw: unknown): PersuratanMutation {
  if (!raw || typeof raw !== "object" || typeof (raw as { action?: unknown }).action !== "string") {
    throw new PersuratanError("Aksi persuratan tidak dikenal.", 400);
  }
  return raw as PersuratanMutation;
}

export async function POST(request: NextRequest) {
  const csrf = verifySameOriginRequest(request);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.error }, { status: 403 });
  }

  try {
    const ctx = await requirePersuratanContext();
    const body = parseBody(await request.json());

    switch (body.action) {
      case "upsert_klasifikasi":
        await upsertKlasifikasi(ctx, body.id, body.data);
        return NextResponse.json({ message: "Klasifikasi surat disimpan." });
      case "delete_klasifikasi":
        await deleteKlasifikasi(ctx, body.id);
        return NextResponse.json({ message: "Klasifikasi surat dihapus." });
      case "upsert_template":
        await upsertTemplate(ctx, body.id, body.data);
        return NextResponse.json({ message: "Template surat disimpan." });
      case "delete_template":
        await deleteTemplate(ctx, body.id);
        return NextResponse.json({ message: "Template surat dihapus." });
      case "update_settings":
        await updateSettings(ctx, body.data);
        return NextResponse.json({ message: "Pengaturan kop & penomoran disimpan." });
      case "update_signer":
        await updateSigner(ctx, body.officialId, body.data);
        return NextResponse.json({ message: "Data penandatangan disimpan." });
      case "create_surat":
        await createSurat(ctx, body.data);
        return NextResponse.json({ message: "Draft surat keluar dibuat." });
      case "update_surat":
        await updateSurat(ctx, body.id, body.data);
        return NextResponse.json({ message: "Draft surat diperbarui." });
      case "delete_surat": {
        const warning = await deleteSurat(ctx, body.id);
        return NextResponse.json({ message: warning || "Draft surat dihapus." });
      }
      case "submit_surat": {
        const result = await submitSurat(ctx, body.ids);
        const skippedNote =
          result.skipped.length > 0 ? ` ${result.skipped.length} surat dilewati karena belum lengkap.` : "";
        return NextResponse.json({
          message: `${result.submitted} surat diajukan untuk TTE.${skippedNote}`,
          skipped: result.skipped,
        });
      }
      case "archive_surat":
        await archiveSurat(ctx, body.id);
        return NextResponse.json({ message: "Surat diarsipkan." });
      case "create_revision":
        await createRevision(ctx, body.id);
        return NextResponse.json({ message: "Draft revisi dibuat dari surat tersebut." });
      case "create_batch": {
        const result = await createBatch(ctx, body.data);
        const incompleteNote =
          result.incomplete > 0 ? ` ${result.incomplete} surat belum lengkap dan perlu dilengkapi.` : "";
        return NextResponse.json({
          message: `${result.total} draft surat dibuat dengan nomor induk ${result.nomorInduk}.${incompleteNote}`,
        });
      }
      case "approve_surat": {
        const result = await approveSurat(ctx, body.ids, getRequestOrigin(request));
        const failedNote = result.failed.length > 0 ? ` ${result.failed.length} gagal diproses.` : "";
        return NextResponse.json({
          message:
            result.issued.length === 1
              ? `Surat terbit dengan nomor ${result.issued[0]}.${failedNote}`
              : `${result.issued.length} surat terbit.${failedNote}`,
          failed: result.failed,
        });
      }
      case "return_surat":
        await returnSurat(ctx, body.id, body.catatan);
        return NextResponse.json({ message: "Surat dikembalikan untuk revisi." });
      case "revoke_surat":
        await revokeSurat(ctx, body.id, body.reason);
        return NextResponse.json({ message: "Surat dicabut dan tidak berlaku lagi." });
      default:
        throw new PersuratanError("Aksi persuratan tidak dikenal.", 400);
    }
  } catch (error) {
    const { body, status } = errorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
