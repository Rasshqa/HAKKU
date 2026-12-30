// SKB 1497/2025 and 1205/2026. National holidays only, excluding collective leave.
const holidays = new Set([
  "2026-01-01","2026-01-16","2026-02-17","2026-03-19","2026-03-21","2026-03-22",
  "2026-04-03","2026-04-05","2026-05-01","2026-05-14","2026-05-27","2026-05-31",
  "2026-06-01","2026-06-16","2026-08-17","2026-08-25","2026-12-25",
  "2027-01-01","2027-01-05","2027-02-06","2027-03-08","2027-03-10","2027-03-11",
  "2027-03-26","2027-03-28","2027-05-01","2027-05-06","2027-05-17","2027-05-20",
  "2027-06-01","2027-06-06","2027-08-15","2027-08-17","2027-12-25","2027-12-26",
]);

// Civil dates use UTC midnight throughout, with the triggering date excluded.
export function deadlineDate(iso: string, days: number, working = false, months = 0): Date | null {
  if (typeof iso !== "string" || iso.startsWith("0000-") || !/^\d{4}-\d{2}-\d{2}$/.test(iso) || !Number.isInteger(days) || days < 0 || days > 366) return null;
  const date = new Date(iso + "T00:00:00Z");
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== iso) return null;
  if (!Number.isInteger(months) || months < 0 || months > 12 || (months && days)) return null;
  if (months) {
    if (date.getUTCFullYear() === 9999 && date.getUTCMonth() + months > 11) return null;
    const day = date.getUTCDate();
    date.setUTCMonth(date.getUTCMonth() + months, 1);
    const end = new Date(date);
    end.setUTCMonth(end.getUTCMonth() + 1, 0);
    date.setUTCDate(Math.min(day, end.getUTCDate()));
    return date;
  }
  if (working && days && date.getUTCFullYear() < 2026) return null;
  while (days > 0) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (date.getUTCFullYear() > 9999) return null;
    if (working && date.getUTCFullYear() > 2027) return null;
    if (working && (date.getUTCDay() % 6 === 0 || holidays.has(date.toISOString().slice(0,10)))) continue;
    days--;
  }
  return date;
}

export const DEADLINE_META: Record<
  "bipartite_30d" | "phk_lawsuit_1y" | "somasi_7d" | "somasi_14d" | "consumer_bpsk" | "police_report",
  { title: string; days: number; basis: string; summary: string }
> = {
  bipartite_30d: {
    title: "Batas Perundingan Bipartit (30 Hari Kerja)",
    days: 30,
    basis: "Pasal 3 ayat (2) UU No. 2 Tahun 2004",
    summary:
      "Perundingan bipartit maksimal 30 hari kerja sejak dimulai. Jika buntu atau ditolak, catat risalah untuk lanjut mediasi Disnaker.",
  },
  phk_lawsuit_1y: {
    title: "Daluwarsa Gugatan PHK (1 Tahun)",
    days: 0,
    basis: "Pasal 82 UU 2/2004 jo. Putusan MK 132/PUU-XXIII/2025",
    summary:
      "Hitung satu tahun sejak mediasi atau konsiliasi berakhir tanpa kesepakatan. Periksa tanggal risalah bersama penasihat hukum.",
  },
  somasi_7d: {
    title: "Tenggat Tanggapan Somasi (7 Hari)",
    days: 7,
    basis: "Contoh waktu respons, sesuaikan isi surat",
    summary: "Contoh jangka tanggapan. Ikuti tanggal dan ketentuan dalam somasi Anda.",
  },
  somasi_14d: {
    title: "Tenggat Somasi & Penyelesaian (14 Hari)",
    days: 14,
    basis: "Contoh waktu respons, sesuaikan isi surat",
    summary: "Contoh jangka tanggapan. Ikuti tanggal dan ketentuan dalam somasi Anda.",
  },
  consumer_bpsk: {
    title: "Estimasi Putusan BPSK (21 Hari Kerja)",
    days: 21,
    basis: "Pasal 55 UU No. 8 Tahun 1999 tentang Perlindungan Konsumen",
    summary:
      "Dihitung sejak gugatan diterima BPSK.",
  },
  police_report: {
    title: "Pengingat pengamanan bukti (contoh 3 hari)",
    days: 3,
    basis: "Saran praktis, segera cari bantuan jika terancam",
    summary:
      "Segera laporkan penipuan atau tindak pidana ke SPKT Polri / CekRekening.id agar jejak digital dan rekening cepat diblokir.",
  },
};

export function agentDeadlineDate(kind: string, iso?: string): Date | null {
  if (typeof kind !== "string" || !Object.hasOwn(DEADLINE_META, kind)) return null;
  const { days } = DEADLINE_META[kind as keyof typeof DEADLINE_META];
  if (!iso) return null;
  const working = kind === "bipartite_30d" || kind === "consumer_bpsk";
  return deadlineDate(iso, days, working, kind === "phk_lawsuit_1y" ? 12 : 0);
}

export function formatDeadlineDate(kind: string, iso?: string): string | null {
  const target = agentDeadlineDate(kind, iso);
  if (!target) return null;
  const working = kind === "bipartite_30d" || kind === "consumer_bpsk";
  const formatted = target.toLocaleDateString("id-ID", {timeZone:"UTC", dateStyle:"long"});
  if (kind.startsWith("somasi") || kind === "police_report") return formatted + " (contoh pengingat)";
  return working ? formatted + " (Senin–Jumat, libur nasional 2026–2027 saja)" : formatted;
}

export function matchesDeadline(kind: string, text: string) {
  const dates = text.match(/\b\d{4}-\d{2}-\d{2}\b/g);
  if (dates && dates.length > 1) return false;
  if (/\b(?:belum|tanggal salah|bukan|misalnya|ralat|koreksi|mungkin|batal|jangan|kira-kira|tidak jadi|belum pasti)\b/i.test(text)) return false;
  switch (kind) {
    case "bipartite_30d": return /bipartit/i.test(text) && /\b(?:sejak|mulai|dimulai|awal|pertama)\b/i.test(text) && !/\b(?:belum dimulai|belum mulai|tanggal phk|surat phk)\b/i.test(text);
    case "phk_lawsuit_1y": return /phk/i.test(text) && /mediasi|konsiliasi/i.test(text) && /gagal|buntu|tidak (?:ada|tercapai)|tanpa (?:hasil|kesepakatan)/i.test(text);
    case "somasi_7d": return /somasi/i.test(text) && /\b7 hari/i.test(text) && !/\b14 hari/i.test(text);
    case "somasi_14d": return /somasi/i.test(text) && /\b14 hari/i.test(text) && !/\b7 hari/i.test(text);
    case "consumer_bpsk": return /\bgugatan\b/i.test(text) &&
      /\b(?:bpsk\s+(?:telah\s+)?menerima\s+gugatan|gugatan(?:\s+konsumen)?\s+(?:telah\s+)?diterima\s+(?:oleh\s+)?bpsk|penerimaan\s+gugatan\s+(?:oleh\s+)?bpsk)\b/i.test(text);
    case "police_report": return /polisi|spkt/i.test(text);
    default: return false;
  }
}
