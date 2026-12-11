"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { formatTimestampWib } from "@/lib/persuratan/numbering";
import { PRODI_LABELS } from "@/lib/supabase/seed-data";
import { ApiError, errorMessage, getJson, postJson } from "@/lib/tugas-akhir/api-client";
import { JENIS_TA_LABELS, JENIS_UJIAN } from "@/lib/tugas-akhir/requirements";
import { FormError } from "@/components/inventaris-ftk/shared";
import {
  DetailList,
  LINK_BUTTON_CLASS,
  PUBLIC_CARD_CLASS,
  PublicPage,
  StatusList,
  StatusPendaftaranBadge,
} from "@/components/tugas-akhir/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { TaStatusMahasiswa } from "@/types/tugas-akhir";

function LoginForm({ onSuccess }: { onSuccess: () => Promise<void> }) {
  const [nim, setNim] = useState("");
  const [nis, setNis] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await postJson("/api/tugas-akhir/public/login", { nim, nis });
      await onSuccess();
    } catch (err) {
      setError(errorMessage(err, "Gagal masuk."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className={`${PUBLIC_CARD_CLASS} space-y-4 max-w-md mx-auto`}>
      <p className="text-sm text-slate-700 dark:text-slate-300">
        Masuk dengan NIM dan NIS yang Anda isi saat mendaftar.
      </p>
      <Input label="NIM" required autoComplete="off" value={nim} onChange={(e) => setNim(e.target.value)} />
      <Input
        label="NIS"
        type="password"
        required
        autoComplete="off"
        value={nis}
        onChange={(e) => setNis(e.target.value)}
      />
      <FormError message={error} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/daftar-ta" className={LINK_BUTTON_CLASS}>
          Daftar Seminar
        </Link>
        <Button type="submit" disabled={busy}>
          {busy ? "Memeriksa..." : "Masuk"}
        </Button>
      </div>
    </form>
  );
}

function StatusDetail({ data, onLogout }: { data: TaStatusMahasiswa; onLogout: () => void }) {
  const { mahasiswa, riwayat } = data;
  return (
    <>
      <section aria-label="Data diri" className={PUBLIC_CARD_CLASS}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">{mahasiswa.nama}</h2>
          <Button type="button" variant="outline" size="sm" onClick={onLogout}>
            <LogOut className="w-4 h-4" aria-hidden="true" />
            Keluar
          </Button>
        </div>
        <DetailList
          items={[
            { label: "NIM", value: mahasiswa.nim, mono: true },
            { label: "NIS", value: mahasiswa.nis, mono: true },
            { label: "Tahun Masuk", value: mahasiswa.tahun_masuk },
            { label: "Program Studi", value: mahasiswa.prodi ? PRODI_LABELS[mahasiswa.prodi] : null },
            { label: "Jenis TA", value: mahasiswa.jenis_ta ? JENIS_TA_LABELS[mahasiswa.jenis_ta] : null },
            { label: "Judul", value: mahasiswa.judul },
            { label: "Komentar", value: mahasiswa.komentar },
          ]}
        />
      </section>

      <section aria-labelledby="status-ta" className={`${PUBLIC_CARD_CLASS} space-y-3`}>
        <h2 id="status-ta" className="text-base font-bold text-slate-900 dark:text-slate-100">
          Status Tugas Akhir
        </h2>
        <StatusList mahasiswa={mahasiswa} />
      </section>

      <section aria-labelledby="riwayat-ta" className={`${PUBLIC_CARD_CLASS} space-y-3`}>
        <h2 id="riwayat-ta" className="text-base font-bold text-slate-900 dark:text-slate-100">
          Riwayat Pendaftaran
        </h2>
        {riwayat.length === 0 ? (
          <p className="text-sm text-slate-600 dark:text-slate-400">Belum ada pendaftaran.</p>
        ) : (
          <ul role="list" className="space-y-2">
            {riwayat.map((item) => (
              <li key={item.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {JENIS_UJIAN[item.jenis_ujian].label}
                  </span>
                  <StatusPendaftaranBadge status={item.status} />
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">{formatTimestampWib(item.created_at)}</p>
                {item.catatan ? (
                  <p className="text-sm text-slate-800 dark:text-slate-200">Catatan staf: {item.catatan}</p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <Link href="/daftar-ta" className={LINK_BUTTON_CLASS}>
          Daftar Seminar
        </Link>
      </section>
    </>
  );
}

export function StudentStatusView() {
  const [data, setData] = useState<TaStatusMahasiswa | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setData(await getJson<TaStatusMahasiswa>("/api/tugas-akhir/public/status"));
      setError("");
    } catch (err) {
      setData(null);
      // 401 berarti belum masuk: cukup tampilkan formulir.
      if (!(err instanceof ApiError && err.status === 401)) setError(errorMessage(err, "Gagal memuat status."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const logout = async () => {
    try {
      await postJson("/api/tugas-akhir/public/logout");
      setData(null);
    } catch (err) {
      setError(errorMessage(err, "Gagal keluar."));
    }
  };

  return (
    <PublicPage title="Cek Status Tugas Akhir">
      <FormError message={error} />
      {loading ? (
        <p role="status" className="text-sm text-slate-700 dark:text-slate-300">
          Memuat status...
        </p>
      ) : data ? (
        <StatusDetail data={data} onLogout={() => void logout()} />
      ) : (
        <LoginForm onSuccess={load} />
      )}
    </PublicPage>
  );
}
