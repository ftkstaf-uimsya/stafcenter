"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Building2, CalendarDays, DoorOpen, Edit3, FileDown, GraduationCap, Plus, Trash2, Upload, Users } from "lucide-react";
import { useSarpras } from "@/lib/supabase/sarpras-context";
import { useJadwal } from "@/lib/akademik/use-jadwal";
import { buildScheduleRows, sortByDayAndTime, type ScheduleRow } from "@/lib/akademik/rows";
import { matchesSearch, parseSearchTerms } from "@/lib/akademik/search";
import { reconcileSelection } from "@/lib/akademik/selection";
import {
  buildPrintFileName,
  describePrintScope,
  JADWAL_PRINT_BODY_CLASS,
  summarizeLabels,
} from "@/lib/akademik/print";
import { printWithBodyClass } from "@/lib/print/print-with-body-class";
import {
  CONDITIONAL_CLASS_LABEL,
  CONDITIONAL_SEMESTER_MIN,
  DAY_LABELS,
  DAY_ORDER,
  formatPeriodLabel,
  formatTimeRange,
  getJakartaDayAndTime,
} from "@/lib/akademik/schedule";
import { PRODI_ENUM_LIST, PRODI_LABELS } from "@/lib/supabase/seed-data";
import { PageHeader } from "@/components/ui/page-header";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { MultiSelect } from "@/components/ui/multi-select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Drawer } from "@/components/ui/drawer";
import { ConfirmDeleteModal } from "@/components/ui/confirm-delete-modal";
import { ErrorStateView, LoadingStateView } from "@/components/ui/data-states";
import { MasterAdminGuard } from "@/components/sarpras/master-admin-guard";
import { SessionCard, WeekSchedule } from "@/components/akademik/week-schedule";
import { EmptyRoomsPanel } from "@/components/akademik/empty-rooms-panel";
import { ShownClassesSummary } from "@/components/akademik/shown-classes-summary";
import { JadwalPrintSheet } from "@/components/akademik/jadwal-print-sheet";
import { ScheduleFormModal } from "@/components/akademik/schedule-form-modal";
import { ImportJadwalModal } from "@/components/akademik/import-jadwal-modal";
import type { CourseSchedule, DayOfWeek } from "@/types/akademik";

type ViewMode = "hari-ini" | "kelas" | "dosen" | "ruang" | "ruang-kosong";

const TEAM_FILTER = "__TIM__";

const VIEW_LABELS: Record<ViewMode, string> = {
  "hari-ini": "Per Hari",
  kelas: "Per Kelas",
  dosen: "Per Dosen",
  ruang: "Per Ruang",
  "ruang-kosong": "Ruang Kosong",
};

const labelsFor = (options: { value: string; label: string }[], ids: string[]) =>
  options.filter((o) => ids.includes(o.value)).map((o) => o.label);

export function JadwalKuliahView() {
  const { academicClasses, courses, lecturers, rooms, canAccessPage, defaultHomeHref } = useSarpras();
  const { data, loading, error, busy, reload, setPeriod, saveSchedule, deleteSchedule, runImport } = useJadwal();

  const [mode, setMode] = useState<ViewMode>("hari-ini");
  const [prodiFilter, setProdiFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [now, setNow] = useState(() => getJakartaDayAndTime());
  const [days, setDays] = useState<DayOfWeek[]>(() => [now.day]);
  // null = belum dipilih, sehingga opsi pertama yang dipakai.
  const [classSelection, setClassSelection] = useState<string[] | null>(null);
  const [lecturerSelection, setLecturerSelection] = useState<string[] | null>(null);
  const [roomSelection, setRoomSelection] = useState<string[] | null>(null);

  const [selected, setSelected] = useState<ScheduleRow | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CourseSchedule | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [deleting, setDeleting] = useState<ScheduleRow | null>(null);

  // Penanda "sedang berlangsung" di tab Hari Ini mengikuti jam WIB.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(getJakartaDayAndTime()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const period = data?.activePeriod ?? "";

  const rows = useMemo(
    () =>
      data
        ? sortByDayAndTime(
            buildScheduleRows(period, data.schedules, { courses, academicClasses, lecturers, rooms })
          )
        : [],
    [academicClasses, courses, data, lecturers, period, rooms]
  );

  const prodiRows = useMemo(
    () => (prodiFilter === "ALL" ? rows : rows.filter((r) => r.academicClass?.prodi === prodiFilter)),
    [prodiFilter, rows]
  );

  // Pilihan hanya memuat entitas yang benar-benar punya sesi pada periode ini.
  const classOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const r of prodiRows) {
      if (r.academicClass) seen.set(r.academicClass.id, `${r.classLabel} (${r.academicClass.class_code})`);
    }
    return [...seen].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
  }, [prodiRows]);

  const lecturerOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const r of prodiRows) seen.set(r.lecturer?.id ?? TEAM_FILTER, r.lecturerLabel);
    return [...seen].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
  }, [prodiRows]);

  const roomOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const r of prodiRows) if (r.room) seen.set(r.room.id, r.room.code);
    return [...seen].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
  }, [prodiRows]);

  const classIds = useMemo(
    () => reconcileSelection(classSelection, classOptions.map((o) => o.value)),
    [classOptions, classSelection]
  );
  const lecturerIds = useMemo(
    () => reconcileSelection(lecturerSelection, lecturerOptions.map((o) => o.value)),
    [lecturerOptions, lecturerSelection]
  );
  const roomIds = useMemo(
    () => reconcileSelection(roomSelection, roomOptions.map((o) => o.value)),
    [roomOptions, roomSelection]
  );

  const searchTerms = useMemo(() => parseSearchTerms(searchQuery), [searchQuery]);
  const isSearching = searchTerms.length > 0;
  const searchResults = useMemo(
    () => (isSearching ? prodiRows.filter((r) => matchesSearch(r.searchText, searchTerms)) : []),
    [isSearching, prodiRows, searchTerms]
  );

  const filteredRows = useMemo(() => {
    if (mode === "kelas") return prodiRows.filter((r) => classIds.includes(r.schedule.class_id));
    if (mode === "dosen") {
      return prodiRows.filter((r) => lecturerIds.includes(r.schedule.lecturer_id ?? TEAM_FILTER));
    }
    if (mode === "ruang") return prodiRows.filter((r) => r.schedule.room_id !== null && roomIds.includes(r.schedule.room_id));
    return prodiRows.filter((r) => days.includes(r.schedule.day_of_week));
  }, [classIds, days, lecturerIds, mode, prodiRows, roomIds]);

  // Sumber tunggal "yang sedang tampil": jadwal dan ringkasan kelas tidak bisa berbeda.
  const visibleRows = mode === "ruang-kosong" ? [] : isSearching ? searchResults : filteredRows;

  if (!canAccessPage("jadwal-kuliah")) {
    return <MasterAdminGuard sectionLabel="Jadwal Kuliah" backHref={defaultHomeHref} />;
  }
  if (loading && !data) return <LoadingStateView message="Memuat jadwal kuliah..." />;
  if (error && !data) {
    return <ErrorStateView title="Gagal Memuat Jadwal Kuliah" description={error} onRetry={() => void reload()} />;
  }
  if (!data) return null;

  const isLive = (row: ScheduleRow) =>
    row.schedule.day_of_week === now.day &&
    row.schedule.start_time <= now.time &&
    now.time < row.schedule.end_time;

  const selectionLabels =
    mode === "kelas"
      ? labelsFor(classOptions, classIds)
      : mode === "dosen"
        ? labelsFor(lecturerOptions, lecturerIds)
        : mode === "ruang"
          ? labelsFor(roomOptions, roomIds)
          : days.map((d) => DAY_LABELS[d]);
  const trimmedQuery = searchQuery.trim();
  const viewPart = isSearching
    ? `Pencarian: "${trimmedQuery}"`
    : `${VIEW_LABELS[mode]}: ${summarizeLabels(selectionLabels)}`;
  const printScope = describePrintScope([
    viewPart,
    prodiFilter === "ALL" ? "Semua Prodi" : `Prodi ${prodiFilter}`,
  ]);
  const exportPdf = () =>
    printWithBodyClass(
      JADWAL_PRINT_BODY_CLASS,
      buildPrintFileName([
        "Jadwal Kuliah",
        isSearching ? `Cari ${trimmedQuery}` : VIEW_LABELS[mode],
        isSearching ? null : summarizeLabels(selectionLabels),
        formatPeriodLabel(period),
      ])
    );

  const openForm = (schedule: CourseSchedule | null) => {
    setEditing(schedule);
    setSelected(null);
    setFormOpen(true);
  };

  // Klik tab Per Hari selalu kembali ke hari ini, sesuai keputusan pemilik.
  const changeMode = (next: ViewMode) => {
    if (next === "hari-ini") setDays([now.day]);
    setMode(next);
  };

  // Hari terakhir yang aktif tidak bisa dimatikan agar tampilan tidak pernah kosong tanpa sebab.
  const toggleDay = (day: DayOfWeek) =>
    setDays((prev) =>
      prev.includes(day) ? (prev.length > 1 ? prev.filter((d) => d !== day) : prev) : DAY_ORDER.filter((d) => d === day || prev.includes(d))
    );

  const activeSelection =
    mode === "kelas"
      ? { ids: classIds, noun: "kelas", hide: "kelas" as const }
      : mode === "dosen"
        ? { ids: lecturerIds, noun: "dosen", hide: "dosen" as const }
        : mode === "ruang"
          ? { ids: roomIds, noun: "ruang", hide: "ruang" as const }
          : null;

  const selector =
    mode === "kelas" ? (
      <MultiSelect
        label="Kelas"
        value={classIds}
        onChange={setClassSelection}
        options={classOptions}
        placeholder="Pilih kelas"
        emptyText="Belum ada kelas terjadwal."
      />
    ) : mode === "dosen" ? (
      <MultiSelect
        label="Dosen"
        value={lecturerIds}
        onChange={setLecturerSelection}
        options={lecturerOptions}
        placeholder="Pilih dosen"
        emptyText="Belum ada dosen terjadwal."
      />
    ) : mode === "ruang" ? (
      <MultiSelect
        label="Ruang"
        value={roomIds}
        onChange={setRoomSelection}
        options={roomOptions}
        placeholder="Pilih ruang"
        emptyText="Belum ada ruang terjadwal."
      />
    ) : null;

  const dayButton = (active: boolean) =>
    `min-h-[44px] px-3 rounded-lg border text-xs font-semibold transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400 ${
      active
        ? "border-campus-navy bg-campus-navy text-white dark:border-sky-400 dark:bg-sky-400 dark:text-slate-950"
        : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
    }`;

  return (
    <div className="space-y-5">
      <PageHeader
        icon={CalendarDays}
        title="Jadwal Kuliah"
        description={`${formatPeriodLabel(period)} • ${rows.length} sesi`}
        actions={
          <>
            {mode !== "ruang-kosong" ? (
              <Button type="button" variant="outline" onClick={exportPdf} disabled={visibleRows.length === 0}>
                <FileDown className="w-4 h-4" aria-hidden="true" />
                <span>Ekspor PDF</span>
              </Button>
            ) : null}
            <Button type="button" variant="outline" onClick={() => setImportOpen(true)}>
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>Impor Excel</span>
            </Button>
            <Button type="button" variant="primary" onClick={() => openForm(null)}>
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Tambah Sesi</span>
            </Button>
          </>
        }
      />

      <SegmentedTabs<ViewMode>
        ariaLabel="Cara melihat jadwal"
        activeId={mode}
        onChange={changeMode}
        tabs={[
          { id: "hari-ini", label: "Per Hari", icon: CalendarDays },
          { id: "kelas", label: "Per Kelas", icon: Users },
          { id: "dosen", label: "Per Dosen", icon: GraduationCap },
          { id: "ruang", label: "Per Ruang", icon: Building2 },
          { id: "ruang-kosong", label: "Ruang Kosong", icon: DoorOpen },
        ]}
      />

      <section
        aria-label="Filter jadwal"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
      >
        <Select
          label="Periode"
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
          options={data.periods.map((p) => ({ value: p, label: formatPeriodLabel(p) }))}
        />
        {mode !== "ruang-kosong" ? (
          <>
            <Select
              label="Program Studi"
              value={prodiFilter}
              onChange={(e) => setProdiFilter(e.target.value)}
              options={[
                { value: "ALL", label: "Semua Prodi" },
                ...PRODI_ENUM_LIST.map((p) => ({ value: p, label: `${p} - ${PRODI_LABELS[p]}` })),
              ]}
            />
            <Input
              label="Cari Jadwal"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Makul, dosen, kelas, ruang, hari"
            />
            {isSearching ? null : selector}
          </>
        ) : null}
        {mode === "hari-ini" && !isSearching ? (
          <div role="group" aria-label="Pilih hari" className="sm:col-span-2 xl:col-span-4 flex flex-wrap items-center gap-1.5">
            {DAY_ORDER.map((day) => (
              <button
                key={day}
                type="button"
                aria-pressed={days.includes(day)}
                onClick={() => toggleDay(day)}
                className={dayButton(days.includes(day))}
              >
                {DAY_LABELS[day]}
              </button>
            ))}
            <span className="mx-1 h-6 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
            <Button type="button" variant="outline" size="sm" onClick={() => setDays([now.day])}>
              Hari Ini
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setDays(DAY_ORDER)}>
              Semua
            </Button>
          </div>
        ) : null}
      </section>

      {mode === "ruang-kosong" ? (
        <EmptyRoomsPanel period={period} rows={rows} />
      ) : rows.length === 0 ? (
        <div className="p-8 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 space-y-3">
          <p className="text-sm text-slate-700 dark:text-slate-300">
            Belum ada jadwal untuk {formatPeriodLabel(period)}.
          </p>
          <Button type="button" variant="primary" onClick={() => setImportOpen(true)}>
            <Upload className="w-4 h-4" aria-hidden="true" />
            <span>Impor dari Excel</span>
          </Button>
        </div>
      ) : isSearching ? (
        <section aria-label="Hasil pencarian" className="space-y-3">
          <p role="status" className="text-sm text-slate-700 dark:text-slate-300">
            <span className="font-bold text-slate-900 dark:text-slate-100">{searchResults.length} sesi</span> cocok
            dengan &ldquo;{searchQuery.trim()}&rdquo;
          </p>
          <WeekSchedule rows={visibleRows} hide={null} onSelect={setSelected} />
        </section>
      ) : mode === "hari-ini" && days.length > 1 ? (
        <WeekSchedule rows={visibleRows} hide="dosen" onSelect={setSelected} />
      ) : mode === "hari-ini" ? (
        visibleRows.length === 0 ? (
          <p className="p-6 text-center text-sm text-slate-600 dark:text-slate-400 rounded-xl border border-dashed border-slate-300 dark:border-slate-700">
            Tidak ada perkuliahan hari {DAY_LABELS[days[0]]}.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
            {visibleRows.map((row) => (
              <SessionCard
                key={row.schedule.id}
                row={row}
                hide="dosen"
                isLive={isLive(row)}
                onSelect={setSelected}
              />
            ))}
          </div>
        )
      ) : activeSelection && activeSelection.ids.length === 0 ? (
        <p className="p-6 text-center text-sm text-slate-600 dark:text-slate-400 rounded-xl border border-dashed border-slate-300 dark:border-slate-700">
          Pilih minimal satu {activeSelection.noun} untuk melihat jadwalnya.
        </p>
      ) : (
        <WeekSchedule
          rows={visibleRows}
          hide={activeSelection && activeSelection.ids.length === 1 ? activeSelection.hide : null}
          onSelect={setSelected}
        />
      )}

      <ShownClassesSummary rows={visibleRows} />
      {visibleRows.length > 0 ? (
        <JadwalPrintSheet rows={visibleRows} period={formatPeriodLabel(period)} scope={printScope} />
      ) : null}

      <Drawer
        isOpen={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.courseLabel ?? ""}
        subtitle={
          selected
            ? `${DAY_LABELS[selected.schedule.day_of_week]}, ${formatTimeRange(selected.schedule.start_time, selected.schedule.end_time)}`
            : undefined
        }
        headerBadge={selected?.isConditional ? <Badge tone="warning">{CONDITIONAL_CLASS_LABEL}</Badge> : null}
        footer={
          selected ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button type="button" variant="danger" onClick={() => setDeleting(selected)}>
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <span>Hapus</span>
              </Button>
              <Button type="button" variant="primary" onClick={() => openForm(selected.schedule)}>
                <Edit3 className="w-4 h-4" aria-hidden="true" />
                <span>Ubah Sesi</span>
              </Button>
            </div>
          ) : null
        }
      >
        {selected?.isConditional ? (
          <p className="mb-3 p-3 rounded-lg border border-amber-300 bg-amber-50 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200">
            Kelas semester {CONDITIONAL_SEMESTER_MIN} ke atas bersifat kondisional: jadwal di SIAKAD hanya mengisi slot,
            sehingga ruang dan mata kuliahnya boleh beririsan.
          </p>
        ) : null}
        {selected ? (
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 text-xs">
            {[
              ["Kelas", `${selected.classLabel} (${selected.academicClass?.class_code ?? "-"})`, true],
              ["Program Studi", selected.academicClass ? PRODI_LABELS[selected.academicClass.prodi] : "-", false],
              ["Semester", selected.semester ? String(selected.semester) : "-", false],
              ["Bobot", selected.course ? `${selected.course.sks} SKS` : "-", false],
              ["Dosen", selected.lecturerLabel, false],
              ["Ruang", selected.room ? `${selected.room.code} - ${selected.room.name}` : selected.roomLabel, true],
            ].map(([label, value, mono]) => (
              <div key={String(label)}>
                <dt className="text-slate-600 dark:text-slate-400">{label}</dt>
                <dd
                  className={`mt-0.5 font-semibold text-slate-900 dark:text-slate-100 ${mono ? "font-mono" : ""}`}
                >
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
      </Drawer>

      <ScheduleFormModal
        isOpen={formOpen}
        period={period}
        editing={editing}
        busy={busy}
        onClose={() => setFormOpen(false)}
        onSave={saveSchedule}
      />

      <ImportJadwalModal
        isOpen={importOpen}
        periods={data.periods}
        defaultPeriod={period}
        busy={busy}
        onClose={() => setImportOpen(false)}
        runImport={runImport}
      />

      <ConfirmDeleteModal
        isOpen={Boolean(deleting)}
        onClose={() => {
          if (!busy) setDeleting(null);
        }}
        title="Hapus Sesi Kuliah"
        targetBadge={deleting?.classLabel}
        targetName={
          deleting
            ? `${deleting.courseLabel} • ${DAY_LABELS[deleting.schedule.day_of_week]} ${formatTimeRange(deleting.schedule.start_time, deleting.schedule.end_time)}`
            : ""
        }
        impactNotes={["Hanya sesi ini yang dihapus. Data Master dosen, makul, kelas, dan ruang tidak berubah."]}
        isSubmitting={busy}
        onConfirm={async () => {
          if (!deleting) return;
          const ok = await deleteSchedule(deleting.schedule.id);
          if (ok) {
            setDeleting(null);
            setSelected(null);
          }
        }}
      />
    </div>
  );
}
