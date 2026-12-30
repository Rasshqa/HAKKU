import { z } from "zod";

const EvidenceItemSchema = z.object({
  id: z.string().max(100),
  code: z.string().max(32),
  title: z.string().min(1).max(200),
  type: z.enum([
    "digital_transaction",
    "digital_communication",
    "written_contract",
    "identity_document",
    "witness_testimony",
    "audio_visual",
  ]),
  dateObtained: z.string().max(64).default(""),
  description: z.string().max(1000).default(""),
  weight: z.enum(["primary", "supporting", "corroborative"]),
  sourceNotes: z.string().max(1500).optional(),
  storageLocation: z.string().max(240).default(""),
  isAvailable: z.boolean().default(true),
});

const ChronologyEventSchema = z.object({
  id: z.string().max(100),
  date: z.string().min(1).max(64),
  time: z.string().max(32).optional(),
  eventTitle: z.string().min(1).max(200),
  description: z.string().max(1500).default(""),
  associatedEvidenceCodes: z.array(z.string().max(32)).max(20).default([]),
});

export const EvidenceAuditInputSchema = z.object({
  caseTitle: z.string().min(1).max(200),
  category: z.string().max(64).default("general_dispute"),
  reporterName: z.string().max(160).default(""),
  reporterNik: z.string().max(32).optional(),
  reporterPhone: z.string().max(40).default(""),
  reporterAddress: z.string().max(400).default(""),
  reportedPartyName: z.string().max(160).default(""),
  reportedPartyContact: z.string().max(160).optional(),
  reportedPartyDetails: z.string().max(400).optional(),
  incidentLocationCity: z.string().max(120).default("Jakarta"),
  incidentDateStart: z.string().max(64).default(""),
  incidentDateEnd: z.string().max(64).optional(),
  totalLossAmount: z.number().finite().min(0).max(1_000_000_000_000).optional(),
  events: z.array(ChronologyEventSchema).max(50).default([]),
  evidences: z.array(EvidenceItemSchema).max(50).default([]),
  includeSearchGrounding: z.boolean().optional(),
});
