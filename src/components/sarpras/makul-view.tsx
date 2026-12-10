"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Edit3,
  Plus,
  Trash2,
} from "lucide-react";
import { useSarpras } from "@/lib/supabase/sarpras-context";
import { useJadwal } from "@/lib/akademik/use-jadwal";
import { formatPeriodLabel } from "@/lib/akademik/schedule";
import { Course } from "@/types/sarpras";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { Drawer } from "@/components/ui/drawer";
import { ConfirmDeleteModal } from "@/components/ui/confirm-delete-modal";
import { DataTable, DataTableColumn } from "@/components/ui/data-table";
import {
  ColumnsTogglePopover,
  FilterPopover,
} from "@/components/ui/filter-popover";
import { EntityDrawerSections } from "@/components/ui/entity-drawer-sections";
import { ErrorStateView, LoadingStateView } from "@/components/ui/data-states";
import { MasterAdminGuard } from "@/components/sarpras/master-admin-guard";
import { PageHeader } from "@/components/ui/page-header";

const SEMESTER_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8];

export function MakulView() {
  const {
    courses,
    lecturers,
    academicClasses,
    campusUnits,
    canAccessPage,
    defaultHomeHref,
    uiSimState,
    setUiSimState,
    addCourse,
    updateCourse,
    deleteCourse,
  } = useSarpras();

  const { data: jadwal } = useJadwal();
  const [searchQuery, setSearchQuery] = useState("");
  const [filterProdi, setFilterProdi] = useState("ALL");
  const [filterSemester, setFilterSemester] = useState("ALL");
  const [filterActive, setFilterActive] = useState("ALL");
  const [hiddenColumnKeys, setHiddenColumnKeys] = useState<string[]>([]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Course | null>(null);
  const [formError, setFormError] = useState("");

  const [name, setName] = useState("");
  const [unitId, setUnitId] = useState("");
  const [prodi, setProdi] = useState("");
  const [semester, setSemester] = useState("1");
  const [sks, setSks] = useState("2");
  const [isActive, setIsActive] = useState("true");

  const [deletingItem, setDeletingItem] = useState<Course | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const inspect = new URLSearchParams(window.location.search).get("inspect");
    if (inspect && courses.some((c) => c.id === inspect)) {
      setSelectedId(inspect);
    }
  }, [courses]);

  const selectedCourse = useMemo(
    () => courses.find((c) => c.id === selectedId) || null,
    [courses, selectedId]
  );

  // Pengampu makul kini berasal dari jadwal: satu makul bisa diampu dosen berbeda per kelas.
  const teachersByCourse = useMemo(() => {
    const result = new Map<string, { classId: string; lecturerId: string | null }[]>();
    if (!jadwal) return result;
    for (const s of jadwal.schedules) {
      const list = result.get(s.course_id) ?? [];
      if (!list.some((t) => t.classId === s.class_id && t.lecturerId === s.lecturer_id)) {
        list.push({ classId: s.class_id, lecturerId: s.lecturer_id });
      }
      result.set(s.course_id, list);
    }
    return result;
  }, [jadwal]);

  const prodiOptions = useMemo(
    () => [...new Set(courses.map((c) => c.prodi))].sort(),
    [courses]
  );

  const filteredCourses = useMemo(() => {
    return courses.filter((c) => {
      const q = searchQuery.trim().toLowerCase();
      const teacherNames = (teachersByCourse.get(c.id) ?? [])
        .map((t) => lecturers.find((l) => l.id === t.lecturerId)?.full_name ?? "")
        .join(" ")
        .toLowerCase();
      const matchSearch =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.prodi.toLowerCase().includes(q) ||
        teacherNames.includes(q);
      const matchProdi = filterProdi === "ALL" || c.prodi === filterProdi;
      const matchSemester =
        filterSemester === "ALL" || String(c.semester) === filterSemester;
      const matchActive =
        filterActive === "ALL" ||
        (filterActive === "ACTIVE" ? c.is_active : !c.is_active);
      return matchSearch && matchProdi && matchSemester && matchActive;
    });
  }, [courses, lecturers, teachersByCourse, searchQuery, filterProdi, filterSemester, filterActive]);

  const activeFilterCount =
    (filterProdi !== "ALL" ? 1 : 0) +
    (filterSemester !== "ALL" ? 1 : 0) +
    (filterActive !== "ALL" ? 1 : 0);

  if (!canAccessPage("makul")) {
    return (
      <MasterAdminGuard
        sectionLabel="Data Master Mata Kuliah (Makul)"
        backHref={defaultHomeHref}
      />
    );
  }

  if (uiSimState === "loading") {
    return <LoadingStateView message="Memuat katalog data master mata kuliah..." />;
  }

  if (uiSimState === "error") {
    return (
      <ErrorStateView
        title="Gagal Memuat Data Master Makul"
        description="Sistem gagal mengambil daftar mata kuliah. Silakan coba muat ulang."
        onRetry={() => setUiSimState("normal")}
      />
    );
  }

  const academicUnitOptions = useMemo(
    () =>
      campusUnits.filter(
        (u) => u.is_active && u.unit_type !== "Ormawa / UKM"
      ),
    [campusUnits]
  );

  const openAddModal = () => {
    setEditingItem(null);
    setName("");
    const firstUnit = academicUnitOptions[0];
    setUnitId(firstUnit?.id || "");
    setProdi(firstUnit?.name || "Semua Program Studi");
    setSemester("1");
    setSks("2");
    setIsActive("true");
    setFormError("");
    setModalOpen(true);
  };

  const openEditModal = (item: Course) => {
    setEditingItem(item);
    setName(item.name);
    const matchedUnit =
      campusUnits.find((u) => u.id === item.unit_id) ||
      campusUnits.find(
        (u) => u.name.trim().toLowerCase() === item.prodi.trim().toLowerCase()
      );
    setUnitId(matchedUnit?.id || "");
    setProdi(matchedUnit?.name || item.prodi);
    setSemester(String(item.semester));
    setSks(String(item.sks));
    setIsActive(item.is_active ? "true" : "false");
    setFormError("");
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim().replace(/\s+/g, " ").toUpperCase();
    const selectedUnit = campusUnits.find((u) => u.id === unitId);
    const cleanProdi = (selectedUnit?.name || prodi).trim();
    const semesterNum = Math.min(8, Math.max(1, Number(semester) || 1));

    if (!cleanName || !cleanProdi) {
      setFormError("Nama Mata Kuliah dan Program Studi wajib diisi.");
      return;
    }

    const dup = courses.some(
      (c) =>
        c.name.toUpperCase() === cleanName &&
        c.prodi === cleanProdi &&
        c.semester === semesterNum &&
        c.id !== editingItem?.id
    );
    if (dup) {
      setFormError(`"${cleanName}" sudah terdaftar untuk ${cleanProdi} semester ${semesterNum}.`);
      return;
    }

    const sksNum = Number(sks);
    if (!Number.isInteger(sksNum) || sksNum < 1 || sksNum > 24) {
      setFormError("SKS harus angka bulat 1–24.");
      return;
    }

    const payload = {
      name: cleanName,
      prodi: cleanProdi,
      unit_id: selectedUnit?.id || null,
      semester: semesterNum,
      sks: sksNum,
      is_active: isActive === "true",
    };

    if (editingItem) {
      updateCourse(editingItem.id, payload);
    } else {
      addCourse(payload);
    }
    setModalOpen(false);
  };

  const columns: DataTableColumn<Course>[] = [
    {
      key: "course_info",
      header: "Nama Mata Kuliah",
      render: (row) => (
        <div className="space-y-1">
          <p className="font-bold text-slate-900 dark:text-slate-100">
            {row.name}
          </p>
          <Badge tone={row.is_active ? "success" : "neutral"}>
            {row.is_active ? "Aktif" : "Nonaktif"}
          </Badge>
        </div>
      ),
    },
    {
      key: "prodi_sks",
      header: "Prodi, Semester & SKS",
      render: (row) => (
        <div className="text-xs space-y-1">
          <p className="font-semibold text-slate-900 dark:text-slate-100">
            {row.prodi}
          </p>
          <p className="font-mono text-slate-700 dark:text-slate-300">
            Semester {row.semester} • <strong>{row.sks} SKS</strong>
          </p>
        </div>
      ),
    },
    {
      key: "teachers",
      header: "Pengampu (Jadwal Aktif)",
      render: (row) => {
        const teachers = teachersByCourse.get(row.id) ?? [];
        const names = [
          ...new Set(
            teachers.map(
              (t) => lecturers.find((l) => l.id === t.lecturerId)?.full_name ?? "Tim Prodi"
            )
          ),
        ];
        return (
          <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
            {names.length > 0 ? names.join("; ") : "Belum terjadwal"}
          </p>
        );
      },
    },
    {
      key: "actions",
      header: "Aksi",
      render: (row) => (
        <div
          className="flex flex-wrap items-center gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => openEditModal(row)}
            aria-label={`Edit makul ${row.name}`}
          >
            <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Edit</span>
          </Button>
          <Button
            type="button"
            variant="danger"
            size="sm"
            onClick={() => {
              setDeleteError("");
              setDeletingItem(row);
            }}
            aria-label={`Hapus makul ${row.name}`}
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          </Button>
        </div>
      ),
    },
  ];

  const drawerTeachers = selectedCourse
    ? teachersByCourse.get(selectedCourse.id) ?? []
    : [];

  return (
    <div className="space-y-5">
      <PageHeader
        icon={BookOpen}
        title="Data Master Mata Kuliah (MAKUL)"
        description="Daftar mata kuliah per prodi dan semester sesuai jadwal SIAKAD. Pengampu tiap kelas diatur di Jadwal Kuliah."
        actions={
          <>
            <Button type="button" variant="primary" onClick={openAddModal}>
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Tambah Makul</span>
            </Button>
          </>
        }
      />

      <section
        aria-label="Filter dan Pencarian Makul"
        className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
      >
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Ketik nama mata kuliah, prodi, atau dosen..."
            aria-label="Cari data mata kuliah"
            className="min-h-[44px] w-full sm:w-72 px-3 py-2 text-xs rounded-md border border-slate-400 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A5F] dark:focus-visible:ring-sky-400"
          />

          <FilterPopover
            title="Filter Data Mata Kuliah"
            activeCount={activeFilterCount}
            onResetAll={() => {
              setFilterProdi("ALL");
              setFilterSemester("ALL");
              setFilterActive("ALL");
            }}
            groups={[
              {
                key: "prodi",
                label: "Program Studi",
                value: filterProdi,
                onChange: setFilterProdi,
                options: [
                  { value: "ALL", label: "Semua Prodi" },
                  ...prodiOptions.map((p) => ({ value: p, label: p })),
                ],
              },
              {
                key: "semester",
                label: "Semester",
                value: filterSemester,
                onChange: setFilterSemester,
                options: [
                  { value: "ALL", label: "Semua Semester" },
                  ...SEMESTER_OPTIONS.map((s) => ({
                    value: String(s),
                    label: `Semester ${s}`,
                  })),
                ],
              },
              {
                key: "active",
                label: "Status Penawaran",
                value: filterActive,
                onChange: setFilterActive,
                options: [
                  { value: "ALL", label: "Semua" },
                  { value: "ACTIVE", label: "Aktif" },
                  { value: "INACTIVE", label: "Nonaktif" },
                ],
              },
            ]}
          />
        </div>

        <ColumnsTogglePopover
          columns={columns.map((c) => ({ key: c.key, label: c.header }))}
          hiddenKeys={hiddenColumnKeys}
          onToggleKey={(key) =>
            setHiddenColumnKeys((prev) =>
              prev.includes(key)
                ? prev.filter((k) => k !== key)
                : [...prev, key]
            )
          }
        />
      </section>

      <DataTable
        columns={columns}
        data={filteredCourses}
        rowKey={(c) => c.id}
        hiddenColumnKeys={hiddenColumnKeys}
        activeRowKey={selectedId}
        onRowClick={(row) => setSelectedId(row.id)}
        emptyTitle="Belum Ada Data Mata Kuliah"
        emptyDescription="Tambahkan mata kuliah baru atau ubah filter pencarian Anda."
        emptyActionLabel="Tambah Makul"
        onEmptyAction={openAddModal}
      />

      <Drawer
        isOpen={Boolean(selectedCourse)}
        onClose={() => setSelectedId(null)}
        title={selectedCourse?.name || ""}
        subtitle={selectedCourse?.prodi}
        headerBadge={
          selectedCourse ? (
            <Badge tone={selectedCourse.is_active ? "success" : "neutral"}>
              {selectedCourse.is_active ? "Aktif" : "Nonaktif"}
            </Badge>
          ) : null
        }
        footer={
          selectedCourse ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                variant="danger"
                onClick={() => {
                  setDeleteError("");
                  setDeletingItem(selectedCourse);
                }}
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <span>Hapus</span>
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={() => openEditModal(selectedCourse)}
              >
                <Edit3 className="w-4 h-4" aria-hidden="true" />
                <span>Edit Makul</span>
              </Button>
            </div>
          ) : null
        }
      >
        {selectedCourse ? (
          <div className="space-y-5">
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-xs">
              <div>
                <dt className="text-slate-600 dark:text-slate-400">Semester</dt>
                <dd className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                  Semester {selectedCourse.semester}
                </dd>
              </div>
              <div>
                <dt className="text-slate-600 dark:text-slate-400">Bobot</dt>
                <dd className="mt-0.5 font-mono font-bold text-slate-900 dark:text-slate-100">
                  {selectedCourse.sks} SKS
                </dd>
              </div>
            </dl>

            <div className="space-y-2">
              <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Pengampu per Kelas{jadwal ? ` ${formatPeriodLabel(jadwal.activePeriod)}` : ""}
              </h3>
              {drawerTeachers.length === 0 ? (
                <p className="p-3 text-xs text-slate-600 dark:text-slate-400 rounded border border-dashed border-slate-300 dark:border-slate-700 text-center">
                  Mata kuliah ini belum ada di jadwal periode aktif.
                </p>
              ) : (
                <ul className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-md">
                  {drawerTeachers.map((t) => (
                    <li
                      key={`${t.classId}-${t.lecturerId ?? "tim"}`}
                      className="p-3 text-xs flex items-center justify-between gap-2"
                    >
                      <span className="font-mono font-bold text-campus-navy dark:text-sky-400">
                        {academicClasses.find((c) => c.id === t.classId)?.class_code ?? "-"}
                      </span>
                      <span className="text-slate-800 dark:text-slate-200 text-right">
                        {lecturers.find((l) => l.id === t.lecturerId)?.full_name ?? "Tim Prodi"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <EntityDrawerSections
              entityType="course"
              entityId={selectedCourse.id}
              baseEventDates={[selectedCourse.created_at]}
            />
          </div>
        ) : null}
      </Drawer>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingItem
            ? `Edit Makul ${editingItem.name}`
            : "Tambah Mata Kuliah Baru"
        }
        description="Prodi, semester, dan nama mata kuliah menjadi kunci pencocokan saat impor jadwal kuliah."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError ? (
            <div
              role="alert"
              className="p-3 rounded-md bg-red-50 dark:bg-red-950 border border-red-600 text-xs font-medium text-red-900 dark:text-red-200"
            >
              {formError}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3">
            {academicUnitOptions.length > 0 ? (
              <Select
                label="Program Studi / Unit Pengampu *"
                value={
                  unitId ||
                  (prodi === "Semua Program Studi"
                    ? "__ALL_PRODI__"
                    : prodi
                    ? "__LEGACY__"
                    : "__ALL_PRODI__")
                }
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "__ALL_PRODI__") {
                    setUnitId("");
                    setProdi("Semua Program Studi");
                    return;
                  }
                  if (val === "__LEGACY__") {
                    setUnitId("");
                    return;
                  }
                  setUnitId(val);
                  const found = campusUnits.find((u) => u.id === val);
                  if (found) setProdi(found.name);
                }}
                options={[
                  ...academicUnitOptions.map((u) => ({
                    value: u.id,
                    label: `${u.code} - ${u.name}`,
                  })),
                  {
                    value: "__ALL_PRODI__",
                    label: "Semua Program Studi (MKU / Umum)",
                  },
                  ...(!unitId && prodi && prodi !== "Semua Program Studi"
                    ? [
                        {
                          value: "__LEGACY__",
                          label: `${prodi} (Data Historis)`,
                        },
                      ]
                    : []),
                ]}
              />
            ) : (
              <Input
                label="Program Studi *"
                placeholder="Contoh: Teknik Informatika"
                value={prodi}
                onChange={(e) => setProdi(e.target.value)}
                required
              />
            )}
          </div>

          <Input
            label="Nama Mata Kuliah *"
            placeholder="Contoh: BAHASA ARAB 1"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select
              label="Semester *"
              value={semester}
              onChange={(e) => setSemester(e.target.value)}
              options={SEMESTER_OPTIONS.map((s) => ({
                value: String(s),
                label: `Semester ${s}`,
              }))}
            />
            <Input
              label="SKS *"
              type="number"
              min={1}
              max={24}
              value={sks}
              onChange={(e) => setSks(e.target.value)}
              required
            />
            <Select
              label="Status Penawaran *"
              value={isActive}
              onChange={(e) => setIsActive(e.target.value)}
              options={[
                { value: "true", label: "Aktif" },
                { value: "false", label: "Nonaktif" },
              ]}
            />
          </div>


          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" variant="primary">
              {editingItem ? "Simpan Perubahan" : "Simpan Makul"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDeleteModal
        isOpen={Boolean(deletingItem)}
        onClose={() => {
          if (!deleting) {
            setDeletingItem(null);
            setDeleteError("");
          }
        }}
        title="Konfirmasi Hapus Mata Kuliah"
        targetBadge={deletingItem ? `Smt ${deletingItem.semester}` : undefined}
        targetName={deletingItem?.name || ""}
        errorMessage={deleteError}
        isSubmitting={deleting}
        impactNotes={[
          "Data mata kuliah beserta catatan dan lampiran terkait akan dihapus dari Data Master.",
          "Mata kuliah yang masih dipakai di Jadwal Kuliah tidak dapat dihapus sampai sesinya dihapus.",
        ]}
        onConfirm={async () => {
          if (!deletingItem) return;
          setDeleting(true);
          setDeleteError("");
          const res = await deleteCourse(deletingItem.id);
          setDeleting(false);
          if (!res.ok) {
            setDeleteError(res.error || "Gagal menghapus mata kuliah.");
            return;
          }
          if (selectedId === deletingItem.id) {
            setSelectedId(null);
          }
          setDeletingItem(null);
        }}
      />
    </div>
  );
}
