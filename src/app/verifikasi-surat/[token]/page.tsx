import type { Metadata } from "next";
import { AlertTriangle, ShieldCheck, ShieldX, Clock, FileText } from "lucide-react";
import { formatTanggalIndonesia, formatTimestampWib } from "@/lib/persuratan/numbering";
import { getPublicSuratVerification } from "@/lib/persuratan/public-verify";
import type { PublicSuratVerification } from "@/types/persuratan";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Verifikasi Surat | StafCenter",
  robots: { index: false, follow: false },
};

const STATUS_VIEW: Record<
  PublicSuratVerification["status"],
  { title: string; description: string; tone: string; icon: typeof ShieldCheck }
> = {
  sah: {
    title: "Surat Sah",
    description: "Surat ini tercatat dan disetujui secara elektronik di sistem StafCenter.",
    tone: "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-200",
    icon: ShieldCheck,
  },
  dicabut: {
    title: "Surat Dicabut",
    description: "Surat ini pernah diterbitkan tetapi sudah dicabut dan tidak berlaku lagi.",
    tone: "border-red-300 bg-red-50 text-red-900 dark:border-red-700 dark:bg-red-950/60 dark:text-red-200",
    icon: ShieldX,
  },
  belum_terbit: {
    title: "Surat Belum Terbit",
    description: "Surat ini masih dalam proses dan belum disetujui. Dokumen belum berlaku.",
    tone: "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200",
    icon: Clock,
  },
  tidak_ditemukan: {
    title: "Surat Tidak Ditemukan",
    description: "Kode QR tidak terdaftar. Dokumen ini tidak dapat dipastikan keasliannya.",
    tone: "border-red-300 bg-red-50 text-red-900 dark:border-red-700 dark:bg-red-950/60 dark:text-red-200",
    icon: AlertTriangle,
  },
};

function DetailRow({ label, value, mono = false }: { label: string; value?: string; mono?: boolean }) {
  if (!value) return null;
  return (
    <div className="py-2.5 grid grid-cols-[8.5rem_1fr] gap-3 text-sm">
      <dt className="text-slate-600 dark:text-slate-400">{label}</dt>
      <dd className={`font-semibold text-slate-900 dark:text-slate-100 break-words ${mono ? "font-mono" : ""}`}>
        {value}
      </dd>
    </div>
  );
}

export default async function VerifikasiSuratPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token: rawToken } = await params;
  let token = rawToken;
  try {
    token = decodeURIComponent(rawToken);
  } catch {
    token = rawToken;
  }
  let result: PublicSuratVerification | null = null;
  try {
    result = await getPublicSuratVerification(token);
  } catch (error) {
    // Pemeriksa dari luar cukup melihat "belum tersedia"; detail galat hanya untuk log server.
    console.error("[verifikasi-surat]", error);
  }

  return (
    <main className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-4 py-6 sm:py-10">
      <div className="w-full max-w-lg mx-auto space-y-4">
        <header className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-campus-navy text-white dark:bg-sky-500 dark:text-slate-950 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              STAFCENTER • VERIFIKASI SURAT
            </p>
            <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Pemeriksaan Keaslian Surat Elektronik
            </h1>
          </div>
        </header>

        {!result ? (
          <section className="rounded-xl border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center">
            <h2 className="text-base font-bold">Layanan verifikasi belum tersedia</h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Sistem verifikasi sedang tidak dapat diakses. Coba lagi beberapa saat lagi.
            </p>
          </section>
        ) : (
          <VerificationCard result={result} token={token} />
        )}

        <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
          Tanda tangan pada surat ini berupa QR tanda tangan elektronik tidak tersertifikasi yang
          diverifikasi oleh sistem StafCenter fakultas. Cocokkan nomor, tanggal, dan perihal di
          halaman ini dengan surat yang Anda pegang.
        </p>
      </div>
    </main>
  );
}

function VerificationCard({ result, token }: { result: PublicSuratVerification; token: string }) {
  const view = STATUS_VIEW[result.status];
  const Icon = view.icon;
  return (
    <article className="rounded-xl border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
      <div className={`p-5 border-b flex items-start gap-3 ${view.tone}`}>
        <Icon className="w-7 h-7 shrink-0" aria-hidden="true" />
        <div>
          <h2 className="text-lg font-bold">{view.title}</h2>
          <p className="mt-0.5 text-xs">{view.description}</p>
        </div>
      </div>
      <dl className="px-5 py-2 divide-y divide-slate-100 dark:divide-slate-800">
        <DetailRow label="Kode QR" value={token.toUpperCase()} mono />
        <DetailRow label="Nomor Surat" value={result.nomor_surat} mono />
        <DetailRow
          label="Tanggal Surat"
          value={result.tanggal_surat ? formatTanggalIndonesia(result.tanggal_surat) : undefined}
        />
        <DetailRow label="Perihal" value={result.perihal} />
        <DetailRow label="Klasifikasi" value={result.klasifikasi} />
        <DetailRow label="Penandatangan" value={result.signer_name} />
        <DetailRow label="Jabatan" value={result.signer_position} />
        <DetailRow
          label="Disetujui"
          value={result.signed_at ? formatTimestampWib(result.signed_at) : undefined}
        />
        <DetailRow
          label="Dicabut"
          value={result.revoked_at ? formatTimestampWib(result.revoked_at) : undefined}
        />
        <DetailRow label="Alasan Dicabut" value={result.revoked_reason} />
        <DetailRow label="Sidik Dokumen" value={result.hash_prefix} mono />
      </dl>
    </article>
  );
}
