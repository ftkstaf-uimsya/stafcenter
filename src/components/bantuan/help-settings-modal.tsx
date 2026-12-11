"use client";

import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { ErrorStateView, LoadingStateView } from "@/components/ui/data-states";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { parseHelpSettings } from "@/lib/bantuan/help-settings";
import { HELP_SETTINGS_URL, useHelpSettings } from "@/lib/bantuan/use-help-settings";
import { useSarpras } from "@/lib/supabase/sarpras-context";
import { errorMessage, patchJson } from "@/lib/tugas-akhir/api-client";
import type { HelpSettings } from "@/types/sarpras";

interface HelpSettingsModalProps {
  onClose: () => void;
  onSaved?: (settings: HelpSettings) => void;
}

/** Dipasang hanya saat dibuka, sehingga formulir selalu memuat nilai terbaru dari server. */
export function HelpSettingsModal({ onClose, onSaved }: HelpSettingsModalProps) {
  const { settings, error, reload } = useHelpSettings();

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Pengaturan Kontak Bantuan"
      description="Kontak ini tampil di Pusat Bantuan untuk semua staf. Kosongkan isian untuk menyembunyikannya."
    >
      {error ? (
        <ErrorStateView
          title="Pengaturan Tidak Dapat Dibuka"
          description={error}
          onRetry={() => void reload()}
        />
      ) : settings ? (
        <HelpSettingsForm initial={settings} onClose={onClose} onSaved={onSaved} />
      ) : (
        <LoadingStateView message="Memuat pengaturan kontak..." />
      )}
    </Modal>
  );
}

function HelpSettingsForm({
  initial,
  onClose,
  onSaved,
}: HelpSettingsModalProps & { initial: HelpSettings }) {
  const { notify } = useSarpras();
  const [draft, setDraft] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const bind = (field: keyof HelpSettings) => ({
    value: draft[field],
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      const { value } = event.target;
      setDraft((prev) => ({ ...prev, [field]: value }));
    },
  });

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = parseHelpSettings(draft);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setError("");
    setSaving(true);
    try {
      const body = await patchJson<{ settings: HelpSettings }>(
        HELP_SETTINGS_URL,
        parsed.data
      );
      onSaved?.(body.settings);
      notify("success", "Kontak Bantuan", "Kontak bantuan diperbarui.");
      onClose();
    } catch (err) {
      setError(errorMessage(err, "Gagal menyimpan kontak bantuan."));
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <Input
        label="Nomor WhatsApp"
        type="tel"
        maxLength={30}
        {...bind("contact_whatsapp")}
      />
      <Input
        label="Nomor Telepon"
        type="tel"
        maxLength={30}
        {...bind("contact_phone")}
      />
      <Input
        label="Email"
        type="email"
        maxLength={120}
        {...bind("contact_email")}
      />
      <Input label="Jam Layanan" maxLength={120} {...bind("office_hours")} />
      {error ? (
        <p
          role="alert"
          className="text-sm font-medium text-red-700 dark:text-red-400"
        >
          {error}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose}>
          Batal
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Menyimpan..." : "Simpan"}
        </Button>
      </div>
    </form>
  );
}
