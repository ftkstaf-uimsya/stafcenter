"use client";

import React, { useRef, useState } from "react";
import { CheckCircle2, ExternalLink, Trash2, Upload } from "lucide-react";
import {
  DOC_LABELS,
  FILE_TOO_LARGE_MESSAGE,
  MAX_PERANGKAT_FILE_BYTES,
  PERANGKAT_DOC_TYPES,
  PERANGKAT_FILE_ACCEPT,
  formatFileSize,
  perangkatFileExtension,
} from "@/lib/rekap-perangkat/perangkat";
import type { MutationResult, PerangkatMutation } from "@/lib/rekap-perangkat/use-rekap-perangkat";
import { Drawer } from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ConfirmDeleteModal } from "@/components/ui/confirm-delete-modal";
import { FormError, TextArea, formatCheckedOn } from "@/components/inventaris-ftk/shared";
import { RowBadges, lecturerLabel } from "@/components/rekap-perangkat/checklist-section";
import type { PerangkatDocType, PerangkatRow } from "@/types/rekap-perangkat";

interface PerangkatDrawerProps {
  row: PerangkatRow | null;
  busy: boolean;
  mutate: (mutation: PerangkatMutation) => Promise<MutationResult>;
  uploadFile: (pengampuId: string, docType: PerangkatDocType, file: File) => Promise<MutationResult>;
  onClose: () => void;
}

function DocumentBlock({
  row,
  doc,
  busy,
  onMark,
  onUpload,
  onUnmark,
}: {
  row: PerangkatRow;
  doc: PerangkatDocType;
  busy: boolean;
  onMark: () => void;
  onUpload: (file: File) => void;
  onUnmark: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const document = row.documents[doc];
  const inputId = `perangkat-file-${row.id}-${doc}`;

  return (
    <section
      aria-label={DOC_LABELS[doc]}
      className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{DOC_LABELS[doc]}</h3>
        {document ? <Badge tone="success">Terkumpul</Badge> : <Badge tone="warning">Belum</Badge>}
      </div>

      {document ? (
        <div className="text-xs text-slate-700 dark:text-slate-300 space-y-0.5">
          <p>
            Dicatat {formatCheckedOn(document.submitted_on)}
            {document.recorded_by ? ` oleh ${document.recorded_by}` : ""}
          </p>
          {document.file_name ? (
            <a
              href={`/api/rekap-perangkat/file/${document.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 min-h-[44px] font-medium text-campus-navy dark:text-sky-300 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400 rounded"
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              {document.file_name}
              {document.file_size ? ` (${formatFileSize(document.file_size)})` : ""}
            </a>
          ) : (
            <p className="text-slate-600 dark:text-slate-400">Tanpa berkas (diserahkan cetak).</p>
          )}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {!document ? (
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onMark}>
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            Tandai Terkumpul
          </Button>
        ) : null}
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={PERANGKAT_FILE_ACCEPT}
          className="sr-only"
          tabIndex={-1}
          aria-label={`Pilih berkas ${DOC_LABELS[doc]}`}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) onUpload(file);
          }}
        />
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => inputRef.current?.click()}>
          <Upload className="w-4 h-4" aria-hidden="true" />
          {document?.file_name ? "Ganti Berkas" : "Unggah Berkas"}
        </Button>
        {document ? (
          <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onUnmark}>
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            Batalkan
          </Button>
        ) : null}
      </div>
    </section>
  );
}

export function PerangkatDrawer({ row, busy, mutate, uploadFile, onClose }: PerangkatDrawerProps) {
  // Parent memberi key = id baris, jadi state awal cukup dibaca sekali dari baris yang dibuka.
  const [isRequired, setIsRequired] = useState(row?.is_required ?? true);
  const [note, setNote] = useState(row?.note ?? "");
  const [error, setError] = useState("");
  const [unmarking, setUnmarking] = useState<PerangkatDocType | null>(null);

  if (!row) return null;

  const run = async (action: Promise<MutationResult>) => {
    setError("");
    const result = await action;
    if (!result.ok) setError(result.error);
    return result.ok;
  };

  const upload = (doc: PerangkatDocType, file: File) => {
    if (!perangkatFileExtension(file.name)) {
      setError("Berkas wajib berformat PDF, DOC, atau DOCX.");
      return;
    }
    if (file.size > MAX_PERANGKAT_FILE_BYTES) {
      setError(FILE_TOO_LARGE_MESSAGE);
      return;
    }
    void run(uploadFile(row.id, doc, file));
  };

  const settingsChanged = isRequired !== row.is_required || note.trim() !== (row.note ?? "");
  const unmarkingDoc = unmarking ? row.documents[unmarking] : undefined;

  return (
    <>
      <Drawer
        isOpen
        onClose={onClose}
        title={row.course_name}
        subtitle={`${lecturerLabel(row)} • ${row.prodi} • Semester ${row.semester} • ${row.sks} SKS`}
        headerBadge={<RowBadges row={row} />}
      >
        <FormError message={error} />

        <div className="space-y-2.5">
          {PERANGKAT_DOC_TYPES.map((doc) => (
            <DocumentBlock
              key={doc}
              row={row}
              doc={doc}
              busy={busy}
              onMark={() => void run(mutate({ action: "mark_document", id: row.id, doc_type: doc }))}
              onUpload={(file) => upload(doc, file)}
              onUnmark={() => setUnmarking(doc)}
            />
          ))}
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Berkas PDF, DOC, atau DOCX maksimal 4 MB. Mengunggah berkas otomatis menandai dokumen terkumpul.
          </p>
        </div>

        <section aria-label="Pengaturan baris" className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <label className="flex items-start gap-3 min-h-[44px] p-3 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={isRequired}
              onChange={(e) => setIsRequired(e.target.checked)}
              className="mt-0.5 w-5 h-5 accent-campus-navy dark:accent-sky-400"
            />
            <span className="text-xs text-slate-700 dark:text-slate-300">
              <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">Wajib mengumpulkan</span>
              Matikan untuk mata kuliah tanpa perangkat (KKN, PPL, Skripsi) atau yang batal diajarkan.
            </span>
          </label>
          <TextArea id={`perangkat-note-${row.id}`} label="Catatan" value={note} onChange={setNote} rows={2} maxLength={500} />
          <Button
            type="button"
            size="sm"
            disabled={busy || !settingsChanged}
            onClick={() => void run(mutate({ action: "update_pengampu", id: row.id, is_required: isRequired, note }))}
          >
            Simpan Pengaturan
          </Button>
        </section>
      </Drawer>

      <ConfirmDeleteModal
        isOpen={unmarking !== null}
        onClose={() => setUnmarking(null)}
        title="Batalkan Dokumen Terkumpul"
        description="Dokumen akan kembali berstatus belum terkumpul."
        targetBadge={unmarking ? DOC_LABELS[unmarking] : undefined}
        targetName={row.course_name}
        impactNotes={unmarkingDoc?.file_name ? [`Berkas "${unmarkingDoc.file_name}" ikut dihapus permanen.`] : []}
        errorMessage={error}
        isSubmitting={busy}
        confirmLabel="Ya, Batalkan"
        onConfirm={async () => {
          if (!unmarking) return;
          const ok = await run(mutate({ action: "unmark_document", id: row.id, doc_type: unmarking }));
          if (ok) setUnmarking(null);
        }}
      />
    </>
  );
}
