"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Building2, CalendarDays, DoorOpen, Edit3, GraduationCap, Plus, Trash2, Upload, Users } from "lucide-react";
import { useSarpras } from "@/lib/supabase/sarpras-context";
import { useJadwal } from "@/lib/akademik/use-jadwal";
import { buildScheduleRows, sortByDayAndTime, type ScheduleRow } from "@/lib/akademik/rows";
import { matchesSearch, parseSearchTerms } from "@/lib/akademik/search";
import {
  CONDITIONAL_CLASS_LABEL,
  CONDITIONAL_SEMESTER_MIN,
  DAY_LABELS,
  formatPeriodLabel,
  formatTimeRange,
  getJakartaDayAndTime,
} from "@/lib/akademik/schedule";
import { PRODI_ENUM_LIST, PRODI_LABELS } from "@/lib/supabase/seed-data";
import { PageHeader } from "@/components/ui/page-header";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Drawer } from "@/components/ui/drawer";
import { ConfirmDeleteModal } from "@/components/ui/confirm-delete-modal";
import { ErrorStateView, LoadingStateView } from "@/components/ui/data-states";
import { MasterAdminGuard } from "@/components/sarpras/master-admin-guard";
import { SessionCard, WeekSchedule } from "@/components/akademik/week-schedule";
import { EmptyRoomsPanel } from "@/components/akademik/empty-rooms-panel";
import { ScheduleFormModal } from "@/components/akademik/schedule-form-modal";
import { ImportJadwalModal } from "@/components/akademik/import-jadwal-modal";
import type { CourseSchedule } from "@/types/akademik";

type ViewMode = "hari-ini" | "kelas" | "dosen" | "ruang" | "ruang-kosong";

const TEAM_FILTER = "__TIM__";

export function JadwalKuliahView() {
  const { academicClasses, courses, lecturers, rooms, canAccessPage, defaultHomeHref } = useSarpras();
  const { data, loading, error, busy, reload, setPeriod, saveSchedule, deleteSchedule, runImport } = useJadwal();

  const [mode, setMode] = useState<ViewMode>("hari-ini");
  const [prodiFilter, setProdiFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [classId, setClassId] = useState("");
  const [lecturerId, setLecturerId] = useState("");
  const [roomId, setRoomId] = useState("");
  const [now, setNow] = useState(() => getJakartaDayAndTime());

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

  useEffect(() => {
    if (!classOptions.some((o) => o.value === classId)) setClassId(classOptions[0]?.value ?? "");
  }, [classId, classOptions]);
  useEffect(() => {
    if (!lecturerOptions.some((o) => o.value === lecturerId)) setLecturerId(lecturerOptions[0]?.value ?? "");
  }, [lecturerId, lecturerOptions]);
  useEffect(() => {
    if (!roomOptions.some((o) => o.value === roomId)) setRoomId(roomOptions[0]?.value ?? "");
  }, [roomId, roomOptions]);

  const todayRows = useMemo(
    () => prodiRows.filter((r) => r.schedule.day_of_week === now.day),
    [now.day, prodiRows]
  );

  const searchTerms = useMemo(() => parseSearchTerms(searchQuery), [searchQuery]);
  const isSearching = searchTerms.length > 0;
  const searchResults = useMemo(
    () => (isSearching ? prodiRows.filter((r) => matchesSearch(r.searchText, searchTerms)) : []),
    [isSearching, prodiRows, searchTerms]
  );

  const filteredRows = useMemo(() => {
    if (mode === "kelas") return prodiRows.filter((r) => r.schedule.class_id === classId);
    if (mode === "dosen") {
      return prodiRows.filter((r) => (r.schedule.lecturer_id ?? TEAM_FILTER) === lecturerId);
    }
    if (mode === "ruang") return prodiRows.filter((r) => r.schedule.room_id === roomId);
    return todayRows;
  }, [classId, lecturerId, mode, prodiRows, roomId, todayRows]);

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

  const openForm = (schedule: CourseSchedule | null) => {
    setEditing(schedule);
    setSelected(null);
    setFormOpen(true);
  };

  const selector =
    mode === "kelas" ? (
      <Select
        label="Kelas"
        value={classId}
        onChange={(e) => setClassId(e.target.value)}
        searchable
        options={classOptions}
        emptyText="Belum ada kelas terjadwal."
      />
    ) : mode === "dosen" ? (
      <Select
        label="Dosen"
        value={lecturerId}
        onChange={(e) => setLecturerId(e.target.value)}
        searchable
        options={lecturerOptions}
        emptyText="Belum ada dosen terjadwal."
      />
    ) : mode === "ruang" ? (
      <Select
        label="Ruang"
        value={roomId}
        onChange={(e) => setRoomId(e.target.value)}
        searchable
        options={roomOptions}
        emptyText="Belum ada ruang terjadwal."
      />
    ) : null;

  return (
    <div className="space-y-5">
      <PageHeader
        icon={CalendarDays}
        title="Jadwal Kuliah"
        description={`${formatPeriodLabel(period)} • ${rows.length} sesi`}
        actions={
          <>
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
        onChange={setMode}
        tabs={[
          { id: "hari-ini", label: `Hari Ini (${DAY_LABELS[now.day]})`, icon: CalendarDays, count: todayRows.length },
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
          <WeekSchedule rows={searchResults} hide={null} onSelect={setSelected} />
        </section>
      ) : mode === "hari-ini" ? (
        filteredRows.length === 0 ? (
          <p className="p-6 text-center text-sm text-slate-600 dark:text-slate-400 rounded-xl border border-dashed border-slate-300 dark:border-slate-700">
            Tidak ada perkuliahan hari {DAY_LABELS[now.day]}.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
            {filteredRows.map((row) => (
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
      ) : (
        <WeekSchedule
          rows={filteredRows}
          hide={mode === "kelas" ? "kelas" : mode === "dosen" ? "dosen" : "ruang"}
          onSelect={setSelected}
        />
      )}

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
