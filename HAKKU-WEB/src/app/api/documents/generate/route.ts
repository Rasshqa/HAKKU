import { readBoundedJson } from "@/lib/security";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { generateLegalDocument, AVAILABLE_DOCUMENT_TEMPLATES } from "@/modules/document/generator";
import { LegalDocumentType } from "@/modules/document/types";
import { CaseCategorySchema, UrgencyLevelSchema } from "@/modules/ai/types";
import { enforceRateLimit } from "@/lib/rate-limiter";

const GenerateDocumentRequestSchema = z.object({
  type: z.enum([
    "bipartite_request",
    "disnaker_tripartite",
    "somasi_warning",
    "bpsk_complaint",
    "legal_aid_chronology",
  ]),
  factSummary: z.object({
    originalStory: z.string().min(1).max(5000),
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
      .max(20)
      .default([]),
  }),
  customFields: z.object({
    senderName: z.string().max(160).default(""),
    senderPhone: z.string().max(60).default(""),
    senderAddress: z.string().max(400).default(""),
    recipientName: z.string().max(160).default(""),
    recipientRoleOrTitle: z.string().max(160).default(""),
    recipientAddress: z.string().max(400).default(""),
    letterCity: z.string().max(120).default("Jakarta"),
    proposedMeetingDate: z.string().max(120).optional(),
    responseDeadlineDays: z.number().int().min(1).max(90).default(7),
    headerMode: z.enum(["institutional", "personal"]).optional(),
    institutionLine1: z.string().max(200).optional(),
    institutionLine2: z.string().max(200).optional(),
    institutionAddress: z.string().max(400).optional(),
    letterNumber: z.string().max(120).optional(),
    attachmentText: z.string().max(200).optional(),
  }),
});

export async function GET() {
  return NextResponse.json({
    success: true,
    data: {
      templates: AVAILABLE_DOCUMENT_TEMPLATES,
    },
  });
}

export async function POST(request: NextRequest) {
  const rateLimitResponse = enforceRateLimit(
    request,
    { burstLimit: 15, hourlyLimit: 60 },
    "documents-generate"
  );
  if (rateLimitResponse) {
    return rateLimitResponse;
  }

  try {
    const rawBody = await readBoundedJson(request, 128 * 1024);
    const parseResult = GenerateDocumentRequestSchema.safeParse(rawBody);

    if (!parseResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Format data permohonan dokumen tidak valid.",
          details: parseResult.error.flatten(),
        },
        { status: 400 }
      );
    }

    const { type, factSummary, customFields } = parseResult.data;

    const document = generateLegalDocument(
      type as LegalDocumentType,
      factSummary,
      customFields,
      new Date()
    );

    return NextResponse.json({
      success: true,
      data: document,
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: "Terjadi kesalahan internal saat membuat draf dokumen hukum.",
      },
      { status: 500 }
    );
  }
}
