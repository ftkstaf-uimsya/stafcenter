"use client";

import React, { useState } from "react";
import { FileStack, Hash, LayoutTemplate, Signature, Tags } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { PersuratanGate } from "@/components/persuratan/persuratan-gate";
import { KlasifikasiPanel } from "@/components/persuratan/klasifikasi-panel";
import { TemplatePanel } from "@/components/persuratan/template-panel";
import { SettingsPanel } from "@/components/persuratan/settings-panel";
import { SignerPanel } from "@/components/persuratan/signer-panel";
import { usePersuratan } from "@/lib/persuratan/use-persuratan";

type TabId = "klasifikasi" | "template" | "pengaturan" | "penandatangan";

export function PersuratanTemplateView() {
  const { data, loading, error, busy, reload, mutate, uploadFile } = usePersuratan();
  const [tab, setTab] = useState<TabId>("klasifikasi");

  return (
    <div className="space-y-5">
      <PageHeader
        icon={LayoutTemplate}
        title="Template & Penomoran"
        description="Atur klasifikasi, template isi surat, kop, format nomor, dan pejabat penandatangan."
      />
      <PersuratanGate data={data} loading={loading} error={error} onRetry={() => void reload()}>
        {(loaded) => (
          <>
            <SegmentedTabs<TabId>
              ariaLabel="Bagian template dan penomoran"
              activeId={tab}
              onChange={setTab}
              tabs={[
                { id: "klasifikasi", label: "Klasifikasi", icon: Tags, count: loaded.klasifikasi.length },
                { id: "template", label: "Template", icon: FileStack, count: loaded.templates.length },
                { id: "pengaturan", label: "Kop & Penomoran", icon: Hash },
                { id: "penandatangan", label: "Penandatangan", icon: Signature, count: loaded.signers.length },
              ]}
            />
            {tab === "klasifikasi" ? <KlasifikasiPanel data={loaded} busy={busy} mutate={mutate} /> : null}
            {tab === "template" ? <TemplatePanel data={loaded} busy={busy} mutate={mutate} /> : null}
            {tab === "pengaturan" ? (
              <SettingsPanel data={loaded} busy={busy} mutate={mutate} uploadFile={uploadFile} />
            ) : null}
            {tab === "penandatangan" ? <SignerPanel data={loaded} busy={busy} mutate={mutate} /> : null}
          </>
        )}
      </PersuratanGate>
    </div>
  );
}
