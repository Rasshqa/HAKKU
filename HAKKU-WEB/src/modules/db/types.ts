import { z } from "zod";
import { CaseFactSummary } from "../intake/types";
import { CaseCategorySchema, UrgencyLevelSchema } from "../ai/types";
import { ReferralOrganization } from "../referral/directory";

export type CaseStatus = "active" | "awaiting_help" | "resolved" | "closed";

export interface CaseRecord {
  id: string;
  caseCode: string;
  userId?: string | null;
  title: string;
  category: string;
  categoryLabel: string;
  urgencyLevel: string;
  status: CaseStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CaseIntakeRecord {
  id: string;
  caseId: string;
  userStatement: string;
  clarificationData: unknown;
  factsSummary: CaseFactSummary;
  confirmedAt?: string;
  createdAt: string;
}

export interface CaseEvaluationRecord {
  id: string;
  caseId: string;
  legalSourceId: string;
  legalSourceTitle: string;
  legalSourceUrl: string;
  articlesCited: unknown[];
  actionOptions: unknown[];
  uncertainties: string[];
  createdAt: string;
}

export interface CaseChecklistRecord {
  id: string;
  caseId: string;
  itemKey: string;
  title: string;
  description: string;
  required: boolean;
  isCompleted: boolean;
  updatedAt: string;
}

export interface SavedCaseDetails {
  caseRecord: CaseRecord;
  intake: CaseIntakeRecord;
  evaluation: CaseEvaluationRecord;
  checklists: CaseChecklistRecord[];
  referrals: ReferralOrganization[];
}

export interface ListCasesFilter {
  limit?: number;
  status?: CaseStatus | "all";
  category?: string;
  search?: string;
  userId?: string | null;
}

export const CreateCaseInputSchema = z.object({
  title: z.string().min(3).max(160).optional(),
  userId: z.string().max(128).optional().nullable(),
  factSummary: z.object({
    originalStory: z.string().min(10, "Cerita minimal 10 karakter").max(5000),
    category: CaseCategorySchema,
    categoryLabel: z.string().min(1).max(120),
    urgencyLevel: UrgencyLevelSchema,
    knownFacts: z.array(z.string().max(500)).max(30),
    unknownFacts: z.array(z.string().max(500)).max(30),
    clarifications: z
      .array(
        z.object({
          questionId: z.string().max(100),
          questionText: z.string().max(500),
          answer: z.string().max(1000),
          isSkipped: z.boolean(),
        })
      )
      .max(20),
    userNotes: z.string().max(2000).optional(),
    confirmedAt: z.string().max(64).optional(),
  }),
  legalSource: z.object({
    id: z.string().max(100),
    title: z.string().max(240),
    sourceUrl: z.string().max(500),
    articles: z.array(z.record(z.string(), z.unknown())).max(30),
    actionOptions: z.array(z.record(z.string(), z.unknown())).max(20),
    uncertainties: z.array(z.string().max(500)).max(20),
  }),
  checklistItems: z
    .array(
      z.object({
        id: z.string().max(100),
        title: z.string().max(240),
        description: z.string().max(1000),
        required: z.boolean(),
        isCompleted: z.boolean(),
      })
    )
    .max(50),
});

// Older Flutter archives use local category names and carry placeholder citations.
// The API chooses the legal reference after parsing the case category.
const legacyCategories = new Map([
  ["digital_scam", "consumer_digital"],
  ["consumer_dispute", "consumer_digital"],
  ["general_civil", "general_dispute"],
  ["other", "general_dispute"],
]);

export const CaseSubmissionSchema = CreateCaseInputSchema.omit({ legalSource: true }).extend({
  factSummary: CreateCaseInputSchema.shape.factSummary.extend({
    category: z.preprocess(
      value => typeof value === "string" ? legacyCategories.get(value) ?? value : value,
      CaseCategorySchema
    ),
  }),
});

export type CreateCaseInput = z.infer<typeof CreateCaseInputSchema>;

export const ToggleChecklistInputSchema = z.object({
  itemKey: z.string().min(1),
  isCompleted: z.boolean(),
});

export const UpdateCaseStatusSchema = z.object({
  status: z.enum(["active", "awaiting_help", "resolved", "closed"]),
});
