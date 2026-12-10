"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Edit3,
  GraduationCap,
  Plus,
  Trash2,
} from "lucide-react";
import { useSarpras } from "@/lib/supabase/sarpras-context";
import { useJadwal } from "@/lib/akademik/use-jadwal";
import { DAY_LABELS, formatPeriodLabel, formatTimeRange } from "@/lib/akademik/schedule";
import { Lecturer } from "@/types/sarpras";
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

export function DosenView() {
  const {
    lecturers,
    courses,
    rooms,
    academicClasses,
    campusUnits,
    canAccessPage,
    defaultHomeHref,
    uiSimState,
    setUiSimState,
    addLecturer,
    updateLecturer,
    deleteLecturer,
  } = useSarpras();

  const { data: jadwal } = useJadwal();
  const [searchQuery, setSearchQuery] = useState("");
  const [filterActive, setFilterActive] = useState("ALL");
  const [hiddenColumnKeys, setHiddenColumnKeys] = useState<string[]>([]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Lecturer | null>(null);
  const [formError, setFormError] = useState("");

  const [fullName, setFullName] = useState("");
  const [unitId, setUnitId] = useState("");
  const [homebaseProdi, setHomebaseProdi] = useState("");
  const [phone, setPhone] = useState("");
  const [isActive, setIsActive] = useState("true");
  const [notes, setNotes] = useState("");

  const [deletingItem, setDeletingItem] = useState<Lecturer | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const inspect = new URLSearchParams(window.location.search).get("inspect");
    if (inspect && lecturers.some((l) => l.id === inspect)) {
      setSelectedId(inspect);
    }
  }, [lecturers]);

  const selectedLecturer = useMemo(
    () => lecturers.find((l) => l.id === selectedId) || null,
    [lecturers, selectedId]
  );

  const filteredLecturers = useMemo(() => {
    return lecturers.filter((l) => {
      const q = searchQuery.trim().toLowerCase();
      const matchSearch =
        !q ||
        l.full_name.toLowerCase().includes(q) ||
        l.homebase_prodi.toLowerCase().includes(q) ||
        (l.phone || "").toLowerCase().includes(q);
      const matchActive =
        filterActive === "ALL" ||
        (filterActive === "ACTIVE" ? l.is_active : !l.is_active);
      return matchSearch && matchActive;
    });
  }, [lecturers, searchQuery, filterActive]);

  // Beban mengajar dihitung dari jadwal periode aktif: SKS dihitung sekali per (kelas, makul).
  const teachingByLecturer = useMemo(() => {
    const result = new Map<string, { sessions: number; sks: number }>();
    if (!jadwal) return result;
    const seen = new Set<string>();
    for (const s of jadwal.schedules) {
      if (!s.lecturer_id) continue;
      const entry = result.get(s.lecturer_id) ?? { sessions: 0, sks: 0 };
      entry.sessions += 1;
      const key = `${s.lecturer_id}|${s.class_id}|${s.course_id}`;
      if (!seen.has(key)) {
        seen.add(key);
        entry.sks += courses.find((c) => c.id === s.course_id)?.sks ?? 0;
      }
      result.set(s.lecturer_id, entry);
    }
    return result;
  }, [courses, jadwal]);

  const activeFilterCount = filterActive !== "ALL" ? 1 : 0;

  if (!canAccessPage("dosen")) {
    return (
      <MasterAdminGuard
        sectionLabel="Data Master Dosen"
        backHref={defaultHomeHref}
      />
    );
  }

  if (uiSimState === "loading") {
    return <LoadingStateView message="Memuat direktori data induk dosen..." />;
  }

  if (uiSimState === "error") {
    return (
      <ErrorStateView
        title="Gagal Memuat Data Master Dosen"
        description="Sistem gagal mengambil daftar dosen. Silakan coba muat ulang."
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
    setFullName("");
    const firstUnit = academicUnitOptions[0];
    setUnitId(firstUnit?.id || "");
    setHomebaseProdi(firstUnit?.name || "");
    setPhone("");
    setIsActive("true");
    setNotes("");
    setFormError("");
    setModalOpen(true);
  };

  const openEditModal = (item: Lecturer) => {
    setEditingItem(item);
    setFullName(item.full_name);
    const matchedUnit =
      campusUnits.find((u) => u.id === item.unit_id) ||
      campusUnits.find(
        (u) =>
          u.name.trim().toLowerCase() ===
          item.homebase_prodi.trim().toLowerCase()
      );
    setUnitId(matchedUnit?.id || "");
    setHomebaseProdi(matchedUnit?.name || item.homebase_prodi);
    setPhone(item.phone || "");
    setIsActive(item.is_active ? "true" : "false");
    setNotes(item.notes || "");
    setFormError("");
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = fullName.trim().replace(/\s+/g, " ");
    const selectedUnit = campusUnits.find((u) => u.id === unitId);
    const cleanProdi = (selectedUnit?.name || homebaseProdi).trim();

    if (!cleanName || !cleanProdi) {
      setFormError("Nama Lengkap dan Program Studi wajib diisi.");
      return;
    }

    const dupName = lecturers.some(
      (l) =>
        l.full_name.toLowerCase() === cleanName.toLowerCase() &&
        l.id !== editingItem?.id
    );
    if (dupName) {
      setFormError(`Dosen "${cleanName}" sudah terdaftar.`);
      return;
    }

    const payload = {
      full_name: cleanName,
      homebase_prodi: cleanProdi,
      unit_id: selectedUnit?.id || null,
      phone: phone.trim(),
      is_active: isActive === "true",
      notes: notes.trim(),
    };

    if (editingItem) {
      updateLecturer(editingItem.id, payload);
    } else {
      addLecturer(payload);
    }
    setModalOpen(false);
  };

  const columns: DataTableColumn<Lecturer>[] = [
    {
      key: "identity",
      header: "Nama Dosen",
      render: (row) => (
        <div className="space-y-1">
          <p className="font-bold text-slate-900 dark:text-slate-100">
            {row.full_name}
          </p>
          <Badge tone={row.is_active ? "success" : "neutral"}>
            {row.is_active ? "Aktif" : "Nonaktif"}
          </Badge>
        </div>
      ),
    },
    {
      key: "prodi",
      header: "Homebase",
      render: (row) => (
        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
          {row.homebase_prodi}
        </p>
      ),
    },
    {
      key: "contact",
      header: "Kontak & Beban Mengajar",
      render: (row) => {
        const load = teachingByLecturer.get(row.id);
        return (
          <div className="text-xs space-y-0.5">
            <p className="font-mono text-slate-900 dark:text-slate-100">
              {row.phone || "-"}
            </p>
            <p className="text-[11px] font-semibold text-campus-navy dark:text-sky-400">
              {load ? `${load.sessions} sesi • ${load.sks} SKS` : "Belum ada jadwal"}
            </p>
          </div>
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
            aria-label={`Edit dosen ${row.full_name}`}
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
            aria-label={`Hapus dosen ${row.full_name}`}
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          </Button>
        </div>
      ),
    },
  ];

  const drawerSessions =
    selectedLecturer && jadwal
      ? jadwal.schedules.filter((s) => s.lecturer_id === selectedLecturer.id)
      : [];

  return (
    <div className="space-y-5">
      <PageHeader
        icon={GraduationCap}
        title="Data Master Dosen"
        description="Daftar dosen pengampu sesuai jadwal kuliah SIAKAD, untuk referensi jadwal dan peminjaman fasilitas."
        actions={
          <>
            <Button type="button" variant="primary" onClick={openAddModal}>
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Tambah Dosen</span>
            </Button>
          </>
        }
      />

      <section
        aria-label="Filter dan Pencarian Dosen"
        className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
      >
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Ketik nama dosen, prodi, atau nomor telepon..."
            aria-label="Cari data dosen"
            className="min-h-[44px] w-full sm:w-72 px-3 py-2 text-xs rounded-md border border-slate-400 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A5F] dark:focus-visible:ring-sky-400"
          />

          <FilterPopover
            title="Filter Data Dosen"
            activeCount={activeFilterCount}
            onResetAll={() => setFilterActive("ALL")}
            groups={[
              {
                key: "active",
                label: "Keaktifan",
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
        data={filteredLecturers}
        rowKey={(l) => l.id}
        hiddenColumnKeys={hiddenColumnKeys}
        activeRowKey={selectedId}
        onRowClick={(row) => setSelectedId(row.id)}
        emptyTitle="Belum Ada Data Dosen"
        emptyDescription="Tambahkan data dosen baru atau sesuaikan kata kunci pencarian Anda."
        emptyActionLabel="Tambah Dosen"
        onEmptyAction={openAddModal}
      />

      <Drawer
        isOpen={Boolean(selectedLecturer)}
        onClose={() => setSelectedId(null)}
        title={selectedLecturer?.full_name || ""}
        subtitle={selectedLecturer?.homebase_prodi}
        headerBadge={
          selectedLecturer ? (
            <Badge tone={selectedLecturer.is_active ? "success" : "neutral"}>
              {selectedLecturer.is_active ? "Aktif" : "Nonaktif"}
            </Badge>
          ) : null
        }
        footer={
          selectedLecturer ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                variant="danger"
                onClick={() => {
                  setDeleteError("");
                  setDeletingItem(selectedLecturer);
                }}
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <span>Hapus</span>
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={() => openEditModal(selectedLecturer)}
              >
                <Edit3 className="w-4 h-4" aria-hidden="true" />
                <span>Edit Dosen</span>
              </Button>
            </div>
          ) : null
        }
      >
        {selectedLecturer ? (
          <div className="space-y-5">
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-xs">
              <div>
                <dt className="text-slate-600 dark:text-slate-400">Homebase</dt>
                <dd className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                  {selectedLecturer.homebase_prodi}
                </dd>
              </div>
              <div>
                <dt className="text-slate-600 dark:text-slate-400">Telepon</dt>
                <dd className="mt-0.5 font-mono text-slate-900 dark:text-slate-100">
                  {selectedLecturer.phone || "-"}
                </dd>
              </div>
              {selectedLecturer.notes ? (
                <div className="sm:col-span-2">
                  <dt className="text-slate-600 dark:text-slate-400">Catatan</dt>
                  <dd className="mt-0.5 text-slate-800 dark:text-slate-200">
                    {selectedLecturer.notes}
                  </dd>
                </div>
              ) : null}
            </dl>

            <div className="space-y-2">
              <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Jadwal Mengajar{jadwal ? ` ${formatPeriodLabel(jadwal.activePeriod)}` : ""} ({drawerSessions.length})
              </h3>
              {drawerSessions.length === 0 ? (
                <p className="p-3 text-xs text-slate-600 dark:text-slate-400 rounded border border-dashed border-slate-300 dark:border-slate-700 text-center">
                  Belum ada sesi kuliah untuk dosen ini pada periode aktif.
                </p>
              ) : (
                <ul className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-md">
                  {drawerSessions.map((s) => {
                    const course = courses.find((c) => c.id === s.course_id);
                    const cls = academicClasses.find((c) => c.id === s.class_id);
                    const room = rooms.find((r) => r.id === s.room_id);
                    return (
                      <li key={s.id} className="p-3 text-xs space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {DAY_LABELS[s.day_of_week]} {formatTimeRange(s.start_time, s.end_time)}
                          </span>
                          <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                            {cls?.class_code ?? "-"} • {room?.code ?? "-"}
                          </span>
                        </div>
                        <p className="text-slate-800 dark:text-slate-200">
                          {course?.name ?? "-"}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <EntityDrawerSections
              entityType="lecturer"
              entityId={selectedLecturer.id}
              baseEventDates={[selectedLecturer.created_at]}
            />
          </div>
        ) : null}
      </Drawer>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingItem
            ? `Edit Dosen ${editingItem.full_name}`
            : "Tambah Data Dosen Baru"
        }
        description="Nama lengkap bergelar dipakai sebagai kunci pencocokan saat impor jadwal kuliah."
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

          <Input
            label="Nama Lengkap & Gelar *"
            placeholder="Contoh: ABDUL BASITH, M.Pd"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {academicUnitOptions.length > 0 ? (
              <Select
                label="Program Studi / Unit Homebase *"
                value={unitId || (homebaseProdi ? "__LEGACY__" : "")}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "__LEGACY__") {
                    setUnitId("");
                    return;
                  }
                  setUnitId(val);
                  const found = campusUnits.find((u) => u.id === val);
                  if (found) setHomebaseProdi(found.name);
                }}
                options={[
                  ...academicUnitOptions.map((u) => ({
                    value: u.id,
                    label: `${u.code} - ${u.name}`,
                  })),
                  ...(!unitId && homebaseProdi
                    ? [
                        {
                          value: "__LEGACY__",
                          label: `${homebaseProdi} (Data Historis)`,
                        },
                      ]
                    : []),
                ]}
              />
            ) : (
              <Input
                label="Program Studi Homebase *"
                placeholder="Contoh: Teknik Informatika"
                value={homebaseProdi}
                onChange={(e) => setHomebaseProdi(e.target.value)}
                required
              />
            )}
            <Select
              label="Status Keaktifan *"
              value={isActive}
              onChange={(e) => setIsActive(e.target.value)}
              options={[
                { value: "true", label: "Aktif" },
                { value: "false", label: "Nonaktif / Cuti" },
              ]}
            />
          </div>

          <Input
            label="Nomor Telepon / WhatsApp"
            placeholder="Contoh: 0813-2211-9001"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />

          <Input
            label="Catatan Bidang / Keterangan"
            placeholder="Contoh: Koordinator laboratorium atau riset terkait"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" variant="primary">
              {editingItem ? "Simpan Perubahan" : "Simpan Data Dosen"}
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
        title="Konfirmasi Hapus Data Dosen"
        targetBadge={deletingItem?.homebase_prodi}
        targetName={deletingItem?.full_name || ""}
        errorMessage={deleteError}
        isSubmitting={deleting}
        impactNotes={
          deletingItem
            ? (() => {
                const sessions = teachingByLecturer.get(deletingItem.id)?.sessions ?? 0;
                return sessions > 0
                  ? [
                      `Dosen ini masih mengampu ${sessions} sesi di Jadwal Kuliah periode aktif; penghapusan akan ditolak sampai sesinya diubah.`,
                    ]
                  : ["Tidak ada sesi Jadwal Kuliah periode aktif yang diampu dosen ini."];
              })()
            : []
        }
        onConfirm={async () => {
          if (!deletingItem) return;
          setDeleting(true);
          setDeleteError("");
          const res = await deleteLecturer(deletingItem.id);
          setDeleting(false);
          if (!res.ok) {
            setDeleteError(res.error || "Gagal menghapus data dosen.");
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
