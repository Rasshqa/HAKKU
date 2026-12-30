/// Jenis kontrak kerja sesuai UU Ketenagakerjaan
enum ContractType {
  pkwtt('PKWTT', 'Karyawan Tetap'),
  pkwt('PKWT', 'Karyawan Kontrak');

  final String code;
  final String label;
  const ContractType(this.code, this.label);
}

/// Alasan PHK dengan multiplier sesuai PP 35/2021 Pasal 41–57
enum TerminationReason {
  efficiency(
    'efficiency',
    'Efisiensi Perusahaan Merugi',
    upMultiplier: 0.5,
    upmkMultiplier: 1.0,
  ),
  efficiencyLoss(
    'efficiency_loss',
    'Efisiensi Akibat Kerugian',
    upMultiplier: 0.5,
    upmkMultiplier: 1.0,
  ),
  efficiencyPrevent(
    'efficiency_prevent',
    'Efisiensi untuk Mencegah Kerugian',
    upMultiplier: 1.0,
    upmkMultiplier: 1.0,
  ),
  closure(
    'closure',
    'Perusahaan tutup tanpa kerugian',
    upMultiplier: 1.0,
    upmkMultiplier: 1.0,
  ),
  forceMajeure(
    'force_majeure',
    'Perusahaan tutup karena keadaan memaksa',
    upMultiplier: 0.5,
    upmkMultiplier: 1.0,
  ),
  acquisitionRefusal(
    'merger_worker_refuse',
    'Menolak perubahan syarat kerja akibat pengambilalihan',
    upMultiplier: 0.5,
    upmkMultiplier: 1.0,
  ),
  bankruptcy(
    'bankruptcy',
    'Perusahaan dinyatakan pailit',
    upMultiplier: 0.5,
    upmkMultiplier: 1.0,
  ),
  violationAfterWarnings(
    'violation_sp3',
    'Pelanggaran setelah tiga peringatan sesuai ketentuan',
    upMultiplier: 0.5,
    upmkMultiplier: 1.0,
  ),
  companyAcquisition(
    'company_acquisition',
    'Penggabungan, peleburan atau pemisahan',
    upMultiplier: 1.0,
    upmkMultiplier: 1.0,
  ),
  illness(
    'illness',
    'Sakit melebihi 12 bulan, belum dapat bekerja',
    upMultiplier: 2.0,
    upmkMultiplier: 1.0,
  ),
  death(
    'death',
    'Meninggal Dunia',
    upMultiplier: 2.0,
    upmkMultiplier: 1.0,
  ),
  retirement(
    'retirement',
    'Pensiun',
    upMultiplier: 1.75,
    upmkMultiplier: 1.0,
  ),
  resignation(
    'resignation',
    'Mengundurkan Diri',
    upMultiplier: 0.0,
    upmkMultiplier: 0.0,
  );

  static TerminationReason? fromCode(String code) {
    const webCodes = {
      'prolonged_illness': illness,
      'merger_company_refuse': companyAcquisition,
    };
    if (webCodes.containsKey(code)) return webCodes[code];
    for (final reason in values) {
      if (reason.code == code) return reason;
    }
    return null;
  }

  final String code;
  final String label;
  final double upMultiplier;
  final double upmkMultiplier;

  const TerminationReason(
    this.code,
    this.label, {
    required this.upMultiplier,
    required this.upmkMultiplier,
  });
}

/// Hasil kalkulasi kompensasi PHK
class CompensationBreakdown {
  final double severancePay; // Uang Pesangon (UP)
  final double longServicePay; // Uang Penghargaan Masa Kerja (UPMK)
  final double rightsReplacementPay; // Uang Penggantian Hak (UPH)
  final double contractCompensation; // Kompensasi PKWT Pasal 15
  final double remainingContractDamages; // Simulasi ganti rugi sisa masa kontrak
  final double grandTotal;

  const CompensationBreakdown({
    required this.severancePay,
    required this.longServicePay,
    required this.rightsReplacementPay,
    required this.contractCompensation,
    required this.remainingContractDamages,
    required this.grandTotal,
  });
}
