import { test, expect } from "@playwright/test";
import {
  buildReminderText,
  courseMatchKey,
  isSubmittedMark,
  isTeamName,
  lecturerMatchKey,
  missingDocs,
  perangkatFileExtension,
  summarizeByLecturer,
  summarizeByProdi,
  toProdiCode,
  toWhatsAppNumber,
} from "../src/lib/rekap-perangkat/perangkat";
import { buildPerangkatWorkbook, parsePerangkatWorkbook, planPerangkatImport } from "../src/lib/rekap-perangkat/excel";
import { matchesFileSignature } from "../src/lib/media/file-signature";
import type { PerangkatRow } from "../src/types/rekap-perangkat";

const PERIOD = "2026/2027-GANJIL";

const row = (id: string, overrides: Partial<PerangkatRow> = {}): PerangkatRow => ({
  id,
  course_id: `c-${id}`,
  course_name: "Bahasa Indonesia",
  prodi: "MPI",
  semester: 1,
  sks: 2,
  lecturer_id: `l-${id}`,
  lecturer_name: "Siti Nur Afifatul Hikmah, M.Pd.",
  lecturer_phone: null,
  is_required: true,
  note: null,
  in_schedule: true,
  documents: {},
  ...overrides,
});

const doc = (id: string) => ({
  id,
  doc_type: "rps" as const,
  file_name: null,
  file_mime: null,
  file_size: null,
  submitted_on: "2026-12-11",
  recorded_by: "Staf",
});

test.describe("Rekap Perangkat: logika murni", () => {
  test("pencocokan nama makul & dosen mengabaikan gelar, tanda baca, dan diakritik", () => {
    expect(courseMatchKey("Pancasila *)")).toBe(courseMatchKey("PANCASILA"));
    expect(courseMatchKey("Qowā’id al-Imla’ ")).toBe(courseMatchKey("QOWAID AL-IMLA"));
    expect(lecturerMatchKey("Dr. Zulfi Zumala Dwi Andriani, M.A.")).toBe(
      lecturerMatchKey("Dr. ZULFI ZUMALA DWI ANDRIANI, S.S., M.A.")
    );
    expect(lecturerMatchKey("Moh Mahmud, M.Pd.")).toBe(lecturerMatchKey("Moh. Mahmud, M.Pd."));
    expect(lecturerMatchKey("Zainul Mun`im, S.H.I., M.A.")).toBe(lecturerMatchKey("Zainul Mun'im, S.H.I., MA."));
    expect(lecturerMatchKey("Drs. H. Muh. Khozin Kharis, MH")).toBe("MUHKHOZINKHARIS");
    expect(isTeamName("Tim Prodi MPI")).toBe(true);
    expect(isTeamName("TEAM PRODI TBIN")).toBe(true);
    expect(toProdiCode("S1-PBA")).toBe("PBA");
    expect(toProdiCode("Tadris Bahasa Inggris")).toBe("TBIG");
    expect(toProdiCode("tipa")).toBe("TIPA");
  });

  test("isi sel status Excel", () => {
    expect(isSubmittedMark("√")).toBe(true);
    expect(isSubmittedMark("v")).toBe(true);
    expect(isSubmittedMark("")).toBe(false);
    expect(isSubmittedMark("-")).toBe(false);
    expect(isSubmittedMark("menyusul")).toBeNull();
  });

  test("rekap per prodi & per dosen hanya menghitung baris wajib", () => {
    const rows = [
      row("a", { documents: { rps: doc("d1") } }),
      row("b", { prodi: "PBA", lecturer_id: null, lecturer_name: null, is_required: false }),
    ];
    const { prodi, total } = summarizeByProdi(rows);
    expect(prodi.map((p) => p.prodi)).toEqual(["MPI"]);
    expect(total.docs.rps).toEqual({ submitted: 1, required: 1 });
    expect(missingDocs(rows[0])).toEqual(["rtm", "kontrak", "uts", "uas"]);
    expect(missingDocs(rows[0], "rps")).toEqual([]);
    expect(missingDocs(rows[1])).toEqual([]);

    const [lecturer] = summarizeByLecturer(rows, "uts");
    expect(lecturer.submitted).toBe(0);
    expect(lecturer.missing[0].docs).toEqual(["uts"]);
    expect(buildReminderText(lecturer, "Semester Ganjil 2026/2027")).toContain("Bahasa Indonesia (MPI smt 1): Soal UTS");
  });

  test("nomor WhatsApp & jenis berkas", () => {
    expect(toWhatsAppNumber("0812-3456-7890")).toBe("6281234567890");
    expect(toWhatsAppNumber("+62 812 3456 7890")).toBe("6281234567890");
    expect(toWhatsAppNumber("12345")).toBeNull();
    expect(perangkatFileExtension("RPS Final.DOCX")).toBe("docx");
    expect(perangkatFileExtension("rps.xlsx")).toBeNull();
    expect(matchesFileSignature(Buffer.from("%PDF-1.7"), "application/pdf")).toBe(true);
    expect(
      matchesFileSignature(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), "application/msword")
    ).toBe(true);
    expect(
      matchesFileSignature(
        Buffer.from("PK\u0003\u0004"),
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      )
    ).toBe(true);
    expect(matchesFileSignature(Buffer.from("%PDF-1.7"), "application/msword")).toBe(false);
  });

  test("ekspor Excel bisa diimpor ulang dan centang lama dicocokkan", async () => {
    const rows = [
      row("a", { documents: { rps: doc("d1") } }),
      row("b", { course_name: "Pendidikan Agama Islam", lecturer_id: null, lecturer_name: null }),
    ];
    const buffer = await buildPerangkatWorkbook(rows, "Semester Ganjil 2026/2027", "2026-12-11");
    const parsed = await parsePerangkatWorkbook(buffer);
    expect(parsed.sheetName).toBe("FTK");
    expect(parsed.rows).toHaveLength(2);

    const target = rows.map((r) => ({ ...r, documents: {} }));
    const plan = planPerangkatImport(parsed, target, PERIOD);
    expect(plan.summary.unmatched).toEqual([]);
    expect(plan.marks).toEqual([{ pengampu_id: "a", doc_type: "rps" }]);

    const again = planPerangkatImport(parsed, rows, PERIOD);
    expect(again.marks).toEqual([]);
    expect(again.summary.existingMarks).toBe(1);
  });
});
