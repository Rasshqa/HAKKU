// Registry links identify instruments. They do not certify applicability to a case.
export const instrumentLinks = {
  "hir-164": { title: "HIR Pasal 164", uri: "https://jdih.mahkamahagung.go.id/legal-product/herzien-inlandsch-reglement-hir/download/1926uu00-.pdf#page=11" },
  "khi": { title: "Kajian KHI oleh BPHN", uri: "https://literasihukum.bphn.go.id/konsultasi-hukum/31489" },
  "kuhperdata": { title: "KUHPerdata", uri: "https://jdih.mahkamahagung.go.id/legal-product/kitab-undang-undang-hukum-perdata/download/dokumen" },
  "pojk40-2024": { title: "POJK 40/2024", uri: "https://ojk.go.id/id/regulasi/Pages/POJK-40-Tahun-2024-Layanan-Pendanaan-Bersama-Berbasis-Teknologi-Informasi.aspx" },
  "pp18-2021": { title: "PP 18/2021", uri: "https://www.peraturan.go.id/id/pp-no-18-tahun-2021" },
  "pp24-1997-atr": { title: "PP 24/1997 di ATR/BPN", uri: "https://jdih.atrbpn.go.id/peraturan/detail/3/peraturan-pemerintah-nomor-24-tahun-1997-tentang-pendaftaran-tanah" },
  "pp24-1997": { title: "PP 24/1997", uri: "https://www.peraturan.go.id/id/pp-no-24-tahun-1997" },
  "pp35-2021": { title: "PP 35/2021", uri: "https://www.peraturan.go.id/id/pp-no-35-tahun-2021" },
  "pp36-2021": { title: "PP 36/2021", uri: "https://www.peraturan.go.id/id/pp-no-36-tahun-2021" },
  "pp49-2025": { title: "PP 49/2025", uri: "https://peraturan.go.id/id/pp-no-49-tahun-2025" },
  "pp51-2023": { title: "PP 51/2023", uri: "https://www.peraturan.go.id/id/pp-no-51-tahun-2023" },
  "seojk19-2025": { title: "SEOJK 19/SEOJK.06/2025", uri: "https://ojk.go.id/id/regulasi/Pages/SEOJK-19-SEOJK06-2025-Penyelenggaraan-LPBBTI.aspx" },
  "uu1-2023": { title: "UU 1/2023", uri: "https://www.peraturan.go.id/id/uu-no-1-tahun-2023" },
  "uu1-2024-ite": { title: "UU 1/2024", uri: "https://www.peraturan.go.id/id/uu-no-1-tahun-2024" },
  "uu1-2026": { title: "UU 1/2026", uri: "https://jdih.bkn.go.id/Detail_peraturan/breaking/2661" },
  "uu11-2008": { title: "UU 11/2008", uri: "https://www.peraturan.go.id/id/uu-no-11-tahun-2008" },
  "uu13-2003": { title: "UU 13/2003", uri: "https://www.peraturan.go.id/id/uu-no-13-tahun-2003" },
  "uu16-2011": { title: "UU 16/2011", uri: "https://www.peraturan.go.id/id/uu-no-16-tahun-2011" },
  "uu2-2004": { title: "UU 2/2004", uri: "https://www.peraturan.go.id/id/uu-no-2-tahun-2004" },
  "uu20-2016": { title: "UU 20/2016", uri: "https://peraturan.go.id/id/uu-no-20-tahun-2016" },
  "uu20-2025": { title: "UU 20/2025", uri: "https://www.peraturan.go.id/id/uu-no-20-tahun-2025" },
  "uu22-2009": { title: "UU 22/2009", uri: "https://www.peraturan.go.id/id/uu-no-22-tahun-2009" },
  "uu24-2011": { title: "UU 24/2011", uri: "https://peraturan.go.id/id/uu-no-24-tahun-2011" },
  "uu25-2009": { title: "UU 25/2009", uri: "https://www.peraturan.go.id/id/uu-no-25-tahun-2009" },
  "uu27-2022": { title: "UU 27/2022", uri: "https://www.peraturan.go.id/id/uu-no-27-tahun-2022" },
  "uu5-1960": { title: "UU 5/1960", uri: "https://www.peraturan.go.id/id/uu-no-5-tahun-1960" },
  "uu6-1983": { title: "UU 6/1983", uri: "https://peraturan.go.id/id/uu-no-6-tahun-1983" },
  "uu6-2023": { title: "UU 6/2023", uri: "https://www.peraturan.go.id/id/uu-no-6-tahun-2023" },
  "uu8-1999": { title: "UU 8/1999", uri: "https://peraturan.go.id/id/uu-no-8-tahun-1999" },
};

type Instrument = keyof typeof instrumentLinks;
const references = new Map<string, Instrument[]>([
  ["PP 36/2021 Pasal 55 dan 61, periksa perubahan PP 51/2023 dan PP 49/2025", ["pp36-2021","pp51-2023","pp49-2025"]],
  ["UU No. 2 Tahun 2004 Pasal 3", ["uu2-2004"]],
  ["PP No. 35/2021 Pasal 15", ["pp35-2021"]],
  ["UU ITE Pasal 28 ayat (1) jo. Pasal 45A ayat (1)", ["uu11-2008","uu1-2024-ite"]],
  ["UU No. 1 Tahun 2023 (KUHP Baru) Pasal 492 (ex Pasal 378 KUHP)", ["uu1-2023"]],
  ["UU No. 8 Tahun 1999 Pasal 4 & Pasal 7", ["uu8-1999"]],
  ["KUHPerdata Pasal 1338", ["kuhperdata"]],
  ["KUHPerdata Pasal 1243", ["kuhperdata"]],
  ["KUHPerdata Pasal 1550", ["kuhperdata"]],
  ["POJK 40/2024 dan SEOJK 19/SEOJK.06/2025", ["pojk40-2024","seojk19-2025"]],
  ["UU PDP No. 27 Tahun 2022 Pasal 65 jo. Pasal 67", ["uu27-2022"]],
  ["KHI Pasal 171 s.d. 175 & KUHPerdata Pasal 830", ["khi","kuhperdata"]],
  ["UUPA Pasal 19 ayat (2) huruf c jo. PP No. 24/1997 & PP No. 18/2021", ["uu5-1960","pp24-1997","pp24-1997-atr","pp18-2021"]],
  ["KUHPerdata Pasal 1365", ["kuhperdata"]],
  ["HIR Pasal 164 / KUHPerdata Pasal 1866", ["hir-164","kuhperdata"]],
  ["Pasal 450 & 451 UU No. 1 Tahun 2023 (KUHP Baru)", ["uu1-2023"]],
  ["UU 20/2025 Pasal 235 ayat (1) huruf f", ["uu20-2025"]],
  ["Pasal 231 & 312 UU No. 22 Tahun 2009", ["uu22-2009"]],
  ["Pasal 18 dan 40 UU No. 25 Tahun 2009", ["uu25-2009"]],
  ["Pasal 83 dan 100 UU No. 20 Tahun 2016", ["uu20-2016"]],
]);

export function articleLinks(label: string) {
  return (references.get(label) ?? []).map(id => instrumentLinks[id]);
}


// The two official catalogues disagree. Keep the links for manual comparison.
export function referenceWarning(label: string) {
  if (references.get(label)?.includes("pp24-1997")) {
    return "Status PP 24/1997 berbeda di dua katalog resmi. Periksa pasal yang berlaku bersama pendamping hukum sebelum menggunakannya.";
  }
  if (references.get(label)?.includes("khi")) {
    return "Tautan KHI berisi pembahasan BPHN. Periksa naskah primer dan hukum waris yang berlaku bagi keluarga Anda.";
  }
}
