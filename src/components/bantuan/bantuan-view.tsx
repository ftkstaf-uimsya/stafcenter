"use client";

import React, { useState } from "react";
import {
  ChevronDown,
  Clock,
  LifeBuoy,
  Mail,
  MessageCircle,
  Phone,
  Settings,
} from "lucide-react";
import { HelpSettingsModal } from "@/components/bantuan/help-settings-modal";
import { Button } from "@/components/ui/button";
import { ErrorStateView, LoadingStateView } from "@/components/ui/data-states";
import { MenuList, MenuRow } from "@/components/ui/menu-row";
import { PageHeader } from "@/components/ui/page-header";
import { useHelpSettings } from "@/lib/bantuan/use-help-settings";
import { HELP_TOPICS } from "@/lib/beranda/help-topics";
import { toWhatsAppNumber } from "@/lib/rekap-perangkat/perangkat";
import { useSarpras } from "@/lib/supabase/sarpras-context";
import type { HelpSettings } from "@/types/sarpras";

const SECTION_TITLE_CLASS =
  "text-base font-bold text-slate-900 dark:text-slate-100";

function ContactList({ settings }: { settings: HelpSettings }) {
  const whatsAppNumber = toWhatsAppNumber(settings.contact_whatsapp);
  const hasContact =
    whatsAppNumber ||
    settings.contact_phone ||
    settings.contact_email ||
    settings.office_hours;
  if (!hasContact) {
    return (
      <p className="text-sm text-slate-600 dark:text-slate-400">
        Kontak bantuan belum diisi oleh Master Admin.
      </p>
    );
  }
  return (
    <MenuList label="Kontak bantuan">
      {whatsAppNumber ? (
        <MenuRow
          icon={MessageCircle}
          title="WhatsApp"
          description={settings.contact_whatsapp}
          href={`https://wa.me/${whatsAppNumber}`}
        />
      ) : null}
      {settings.contact_phone ? (
        <MenuRow
          icon={Phone}
          title="Telepon"
          description={settings.contact_phone}
          href={`tel:${settings.contact_phone.replace(/[^\d+]/g, "")}`}
        />
      ) : null}
      {settings.contact_email ? (
        <MenuRow
          icon={Mail}
          title="Email"
          description={settings.contact_email}
          href={`mailto:${settings.contact_email}`}
        />
      ) : null}
      {settings.office_hours ? (
        <MenuRow
          icon={Clock}
          title="Jam Layanan"
          description={settings.office_hours}
        />
      ) : null}
    </MenuList>
  );
}

export function BantuanView() {
  const { authUser, canAccessPage } = useSarpras();
  const { settings, error, reload, setSettings } = useHelpSettings();
  const [modalOpen, setModalOpen] = useState(false);
  const isMasterAdmin = authUser?.role === "master_admin";
  const topics = HELP_TOPICS.filter(
    (topic) => !topic.pageKey || canAccessPage(topic.pageKey)
  );

  return (
    <div className="space-y-5">
      <PageHeader
        icon={LifeBuoy}
        title="Pusat Bantuan"
        description="Panduan singkat memakai aplikasi dan kontak yang bisa dihubungi."
        actions={
          isMasterAdmin ? (
            <Button variant="outline" onClick={() => setModalOpen(true)}>
              <Settings className="w-4 h-4" aria-hidden="true" />
              Atur Kontak
            </Button>
          ) : undefined
        }
      />

      <section aria-labelledby="panduan-singkat" className="space-y-2">
        <h2 id="panduan-singkat" className={SECTION_TITLE_CLASS}>
          Panduan Singkat
        </h2>
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden divide-y divide-slate-200 dark:border-slate-800 dark:bg-slate-900 dark:divide-slate-800">
          {topics.map((topic) => (
            <details key={topic.question} className="group">
              <summary className="min-h-[52px] flex items-center justify-between gap-3 px-4 py-3 cursor-pointer list-none text-sm font-semibold text-slate-900 hover:bg-slate-50 dark:text-slate-100 dark:hover:bg-slate-800/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400 [&::-webkit-details-marker]:hidden">
                {topic.question}
                <ChevronDown
                  className="w-4 h-4 shrink-0 text-slate-500 transition-transform duration-150 group-open:rotate-180 dark:text-slate-400"
                  aria-hidden="true"
                />
              </summary>
              <p className="px-4 pb-4 text-sm text-slate-700 dark:text-slate-300">
                {topic.answer}
              </p>
            </details>
          ))}
        </div>
      </section>

      <section aria-labelledby="hubungi-kami" className="space-y-2">
        <h2 id="hubungi-kami" className={SECTION_TITLE_CLASS}>
          Hubungi Kami
        </h2>
        {error ? (
          <ErrorStateView
            title="Kontak Tidak Dapat Dimuat"
            description={error}
            onRetry={() => void reload()}
          />
        ) : settings ? (
          <ContactList settings={settings} />
        ) : (
          <LoadingStateView message="Memuat kontak bantuan..." />
        )}
      </section>

      {modalOpen ? (
        <HelpSettingsModal
          onClose={() => setModalOpen(false)}
          onSaved={setSettings}
        />
      ) : null}
    </div>
  );
}
