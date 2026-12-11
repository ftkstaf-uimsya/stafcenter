"use client";

import React, { useState } from "react";
import {
  CircleUserRound,
  Contact,
  History,
  Info,
  LayoutGrid,
  LifeBuoy,
  LogOut,
  Moon,
  Sun,
  Users,
} from "lucide-react";
import { HelpSettingsModal } from "@/components/bantuan/help-settings-modal";
import { ShortcutSettingsModal } from "@/components/akun/shortcut-settings-modal";
import { Badge } from "@/components/ui/badge";
import { MenuList, MenuRow } from "@/components/ui/menu-row";
import { PageHeader } from "@/components/ui/page-header";
import { getDisplayName, getRoleLabel } from "@/lib/auth/permissions";
import { useSarpras } from "@/lib/supabase/sarpras-context";

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter((word) => /^\p{L}/u.test(word))
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("");
}

export function ProfilView({ appVersion }: { appVersion: string }) {
  const { authUser, theme, toggleTheme, signOut } = useSarpras();
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [shortcutModalOpen, setShortcutModalOpen] = useState(false);
  const isMasterAdmin = authUser?.role === "master_admin";
  const displayName = getDisplayName(authUser);

  return (
    <div className="space-y-5">
      <PageHeader icon={CircleUserRound} title="Profil & Bantuan" />

      <section
        aria-label="Profil akun"
        className="flex items-center gap-4 p-5 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
      >
        <span
          aria-hidden="true"
          className="w-16 h-16 shrink-0 inline-flex items-center justify-center rounded-full bg-campus-navy text-white text-xl font-bold dark:bg-sky-500 dark:text-slate-950"
        >
          {getInitials(displayName)}
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 break-words">
            {displayName}
          </h2>
          {authUser ? (
            <p className="text-sm text-slate-600 dark:text-slate-400 break-all">
              @{authUser.username}
            </p>
          ) : null}
          <Badge tone="info" className="mt-1.5">
            {getRoleLabel(authUser)}
          </Badge>
        </div>
      </section>

      <MenuList label="Menu akun dan bantuan">
        <MenuRow
          icon={theme === "light" ? Moon : Sun}
          title={theme === "light" ? "Aktifkan Tema Gelap" : "Aktifkan Tema Terang"}
          onClick={toggleTheme}
        />
        <MenuRow
          icon={LayoutGrid}
          title="Atur Pintasan Beranda"
          description="Pilih halaman yang tampil langsung di Beranda."
          onClick={() => setShortcutModalOpen(true)}
        />
        <MenuRow
          icon={History}
          title="Riwayat Aktivitas"
          description="Catatan peminjaman, reservasi, dan perbaikan."
          href="/aktivitas"
        />
        {isMasterAdmin ? (
          <MenuRow
            icon={Users}
            title="Kelola Akun Staf"
            description="Tambah akun dan atur izin halaman."
            href="/sarpras/akun"
          />
        ) : null}
        {isMasterAdmin ? (
          <MenuRow
            icon={Contact}
            title="Pengaturan Kontak Bantuan"
            description="Ubah WhatsApp, telepon, email, dan jam layanan."
            onClick={() => setContactModalOpen(true)}
          />
        ) : null}
        <MenuRow
          icon={LifeBuoy}
          title="Pusat Bantuan"
          description="Panduan singkat dan kontak yang bisa dihubungi."
          href="/bantuan"
        />
        <MenuRow
          icon={Info}
          title="Tentang Aplikasi"
          description={`FTK UIMSYA versi ${appVersion}`}
        />
        {authUser ? (
          <MenuRow
            icon={LogOut}
            title="Keluar"
            tone="danger"
            onClick={() => void signOut()}
          />
        ) : null}
      </MenuList>

      {shortcutModalOpen ? (
        <ShortcutSettingsModal onClose={() => setShortcutModalOpen(false)} />
      ) : null}
      {contactModalOpen ? (
        <HelpSettingsModal onClose={() => setContactModalOpen(false)} />
      ) : null}
    </div>
  );
}
