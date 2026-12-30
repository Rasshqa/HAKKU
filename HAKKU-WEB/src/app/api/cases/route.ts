import { readBoundedJson } from "@/lib/security";
import { NextRequest, NextResponse } from "next/server";
import { CaseSubmissionSchema, CaseStatus } from "@/modules/db/types";
import { caseLegalSource } from "@/modules/legal/corpus";
import { getCaseRepository } from "@/modules/db/repository";
import { getServerSessionUser } from "@/lib/auth/server";
import { enforceRateLimit } from "@/lib/rate-limiter";
import {
  assertJsonBodySize,
  enforceSameOriginForMutation,
  logServerErrorSafely,
} from "@/lib/security";

export async function POST(request: NextRequest) {
  const originError = enforceSameOriginForMutation(request);
  if (originError) return originError;

  const rateLimitResponse = enforceRateLimit(
    request,
    { burstLimit: 15, hourlyLimit: 60 },
    "cases-create"
  );
  if (rateLimitResponse) {
    return rateLimitResponse;
  }

  const sizeError = assertJsonBodySize(request, 128 * 1024);
  if (sizeError) return sizeError;

  try {
    const rawBody = await readBoundedJson(request, 128 * 1024);

    if (!rawBody) {
      return NextResponse.json(
        {
          success: false,
          error: "Format request tidak valid. Diperlukan JSON body.",
        },
        { status: 400 }
      );
    }

    const sessionUser = await getServerSessionUser(request);
    if (!sessionUser) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Silakan masuk dengan akun Anda untuk menyimpan berkas perkara ke cloud secara privat.",
          requiresAuth: true,
        },
        { status: 401 }
      );
    }

    // Cegah IDOR / user impersonation: userId wajib berasal dari sesi terautentikasi
    const bodyWithUser = {
      ...rawBody,
      userId: sessionUser.id,
    };

    const parseResult = CaseSubmissionSchema.safeParse(bodyWithUser);

    if (!parseResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Data perkara belum lengkap atau formatnya tidak sesuai.",
        },
        { status: 400 }
      );
    }

    const repository = getCaseRepository(sessionUser.id);
    const savedCase = await repository.createCase({
      ...parseResult.data,
      legalSource: caseLegalSource(parseResult.data.factSummary.category),
    });

    return NextResponse.json(
      {
        success: true,
        data: {
          id: savedCase.caseRecord.id,
          caseCode: savedCase.caseRecord.caseCode,
          title: savedCase.caseRecord.title,
          status: savedCase.caseRecord.status,
          createdAt: savedCase.caseRecord.createdAt,
        },
      },
      {
        status: 201,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error: unknown) {
    logServerErrorSafely("HAKKU API cases POST", error);
    return NextResponse.json(
      {
        success: false,
        error: "Terjadi kesalahan server saat menyimpan data perkara.",
      },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  const rateLimitResponse = enforceRateLimit(
    request,
    { burstLimit: 30, hourlyLimit: 180 },
    "cases-list"
  );
  if (rateLimitResponse) {
    return rateLimitResponse;
  }

  try {
    const sessionUser = await getServerSessionUser(request);
    if (!sessionUser) {
      return NextResponse.json(
        {
          success: false,
          error: "Autentikasi diperlukan untuk mengakses daftar perkara cloud Anda.",
          requiresAuth: true,
        },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const limitParam = searchParams.get("limit");
    const statusParam = (searchParams.get("status") || "all") as CaseStatus | "all";
    const categoryParam = searchParams.get("category") || "all";
    const searchQuery = searchParams.get("search") || "";
    const limit = limitParam
      ? Math.min(Math.max(1, parseInt(limitParam, 10) || 20), 100)
      : 20;

    const repository = getCaseRepository(sessionUser.id);
    const cases = await repository.listCases({
      limit,
      status: statusParam,
      category: categoryParam,
      search: searchQuery,
      userId: sessionUser.id,
    });

    return NextResponse.json(
      {
        success: true,
        data: cases,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, must-revalidate",
        },
      }
    );
  } catch (error: unknown) {
    logServerErrorSafely("HAKKU API cases GET", error);
    return NextResponse.json(
      {
        success: false,
        error: "Terjadi kesalahan server saat memuat daftar perkara.",
      },
      { status: 500 }
    );
  }
}
