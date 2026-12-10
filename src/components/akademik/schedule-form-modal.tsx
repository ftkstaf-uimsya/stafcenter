"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  angkatanToSemester,
  buildSemesterClassLabel,
  DAY_LABELS,
  DAY_ORDER,
  formatPeriodLabel,
  TEAM_TEACHING_LABEL,
} from "@/lib/akademik/schedule";
import type { SaveScheduleResult } from "@/lib/akademik/use-jadwal";
import { PRODI_LABELS } from "@/lib/supabase/seed-data";
import { useSarpras } from "@/lib/supabase/sarpras-context";
import type { CourseSchedule, DayOfWeek, ScheduleInput } from "@/types/akademik";

interface ScheduleFormModalProps {
  isOpen: boolean;
  period: string;
  editing: CourseSchedule | null;
  busy: boolean;
  onClose: () => void;
  onSave: (id: string | null, input: ScheduleInput, allowConflict: boolean) => Promise<SaveScheduleResult>;
}

export function ScheduleFormModal({ isOpen, period, editing, busy, onClose, onSave }: ScheduleFormModalProps) {
  const { academicClasses, courses, lecturers, rooms } = useSarpras();
  const [classId, setClassId] = useState("");
  const [courseId, setCourseId] = useState("");
  const [lecturerId, setLecturerId] = useState("");
  const [roomId, setRoomId] = useState("");
  const [day, setDay] = useState<DayOfWeek>(1);
  const [startTime, setStartTime] = useState("08:00");
  const [endTime, setEndTime] = useState("09:20");
  const [formError, setFormError] = useState("");
  const [conflictMessage, setConflictMessage] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setClassId(editing?.class_id ?? "");
    setCourseId(editing?.course_id ?? "");
    setLecturerId(editing?.lecturer_id ?? "");
    setRoomId(editing?.room_id ?? "");
    setDay(editing?.day_of_week ?? 1);
    setStartTime(editing?.start_time ?? "08:00");
    setEndTime(editing?.end_time ?? "09:20");
    setFormError("");
    setConflictMessage("");
  }, [editing, isOpen]);

  const classOptions = useMemo(
    () =>
      academicClasses
        .filter((c) => c.is_active || c.id === classId)
        .map((c) => {
          const semester = angkatanToSemester(period, c.angkatan_year);
          return {
            value: c.id,
            label: `${buildSemesterClassLabel(c.prodi, semester, c.class_section)} (${c.class_code})`,
          };
        })
        .sort((a, b) => a.label.localeCompare(b.label)),
    [academicClasses, classId, period]
  );

  // Makul dibatasi ke prodi & semester kelas terpilih agar tidak salah pilih.
  const courseOptions = useMemo(() => {
    const cls = academicClasses.find((c) => c.id === classId);
    const semester = cls ? angkatanToSemester(period, cls.angkatan_year) : null;
    return courses
      .filter(
        (c) =>
          c.id === courseId ||
          (c.is_active && (!cls || (c.prodi === PRODI_LABELS[cls.prodi] && c.semester === semester)))
      )
      .map((c) => ({ value: c.id, label: `${c.name} (${c.sks} SKS)` }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [academicClasses, classId, courseId, courses, period]);

  const submit = async (allowConflict: boolean) => {
    setFormError("");
    if (!classId || !courseId) {
      setFormError("Kelas dan mata kuliah wajib dipilih.");
      return;
    }
    if (!startTime || !endTime || startTime >= endTime) {
      setFormError("Jam selesai harus setelah jam mulai.");
      return;
    }
    const result = await onSave(
      editing?.id ?? null,
      {
        academic_period: period,
        class_id: classId,
        course_id: courseId,
        lecturer_id: lecturerId || null,
        room_id: roomId || null,
        day_of_week: day,
        start_time: startTime,
        end_time: endTime,
      },
      allowConflict
    );
    if (result.ok) {
      onClose();
      return;
    }
    if (result.canOverride) {
      setConflictMessage(result.error);
    } else {
      setConflictMessage("");
      setFormError(result.error);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={editing ? "Ubah Sesi Kuliah" : "Tambah Sesi Kuliah"}
      description={formatPeriodLabel(period)}
      maxWidthClass="max-w-2xl"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit(false);
        }}
        className="space-y-4"
      >
        {formError ? (
          <div
            role="alert"
            className="p-3 rounded-lg border border-red-600 bg-red-50 dark:bg-red-950 text-xs font-medium text-red-900 dark:text-red-200"
          >
            {formError}
          </div>
        ) : null}
        {conflictMessage ? (
          <div
            role="alert"
            className="p-3 rounded-lg border border-amber-400 bg-amber-50 dark:border-amber-600 dark:bg-amber-950/60 text-xs text-amber-900 dark:text-amber-200 space-y-2"
          >
            <p className="flex items-start gap-2 font-medium">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{conflictMessage} Simpan tetap jika memang disengaja (misalnya kelas gabungan).</span>
            </p>
            <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => void submit(true)}>
              Tetap Simpan
            </Button>
          </div>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select
            label="Kelas *"
            value={classId}
            onChange={(e) => {
              setClassId(e.target.value);
              setCourseId("");
            }}
            searchable
            placeholder="Pilih kelas"
            options={classOptions}
          />
          <Select
            label="Mata Kuliah *"
            value={courseId}
            onChange={(e) => setCourseId(e.target.value)}
            searchable
            placeholder={classId ? "Pilih mata kuliah" : "Pilih kelas dahulu"}
            emptyText="Belum ada makul untuk prodi & semester kelas ini. Tambahkan di Data Master Makul."
            options={courseOptions}
          />
          <Select
            label="Dosen"
            value={lecturerId}
            onChange={(e) => setLecturerId(e.target.value)}
            searchable
            options={[
              { value: "", label: TEAM_TEACHING_LABEL },
              ...lecturers
                .filter((l) => l.is_active || l.id === lecturerId)
                .map((l) => ({ value: l.id, label: l.full_name })),
            ]}
          />
          <Select
            label="Ruang"
            value={roomId}
            onChange={(e) => setRoomId(e.target.value)}
            searchable
            options={[
              { value: "", label: "Belum ada ruang" },
              ...rooms.map((r) => ({ value: r.id, label: `${r.code} - ${r.name}` })),
            ]}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Select
            label="Hari *"
            value={String(day)}
            onChange={(e) => setDay(Number(e.target.value) as DayOfWeek)}
            options={DAY_ORDER.map((d) => ({ value: String(d), label: DAY_LABELS[d] }))}
          />
          <Input
            label="Jam Mulai *"
            type="time"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            required
          />
          <Input
            label="Jam Selesai *"
            type="time"
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
            required
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
          <Button type="button" variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            {editing ? "Simpan Perubahan" : "Simpan Sesi"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
