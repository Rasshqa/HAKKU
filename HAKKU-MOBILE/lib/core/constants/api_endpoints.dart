/// Endpoint REST API HAKKU Web — ubah BASE_URL sesuai deployment
class ApiEndpoints {
  ApiEndpoints._();

  /// URL dasar HAKKU Web API (dapat ditimpa via --dart-define=HAKKU_API_BASE_URL=...)
  static const String baseUrl = String.fromEnvironment(
    'HAKKU_API_BASE_URL',
    defaultValue: 'https://www.hakku.biz.id',
  );

  // Intake & Analysis
  static const String intakeAnalyze = '/api/intake/analyze';

  // Consultation & Agentic Execution
  static const String consultationChat = '/api/consultation/chat';
  static const String agentExecute = '/api/agent/execute';

  // Contract Scanner
  static const String contractAnalyze = '/api/contract/analyze';

  // Documents
  static const String documentsGenerate = '/api/documents/generate';

  // Calculator
  static const String calculator = '/api/calculator';

  // Evidence
  static const String evidenceAudit = '/api/evidence/audit';

  // Cases
  static const String cases = '/api/cases';
  static String caseDetail(String idOrCode) => '/api/cases/$idOrCode';
  static String caseChecklist(String idOrCode) =>
      '/api/cases/$idOrCode/checklist';
}
