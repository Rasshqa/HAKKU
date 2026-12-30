import { readBoundedJson } from "@/lib/security";
import { NextRequest, NextResponse } from "next/server";
import { getCaseRepository } from "@/modules/db/repository";
import { UpdateCaseStatusSchema } from "@/modules/db/types";
import { getServerSessionUser } from "@/lib/auth/server";
import { enforceRateLimit } from "@/lib/rate-limiter";
import {
  assertJsonBodySize,
  enforceSameOriginForMutation,
  logServerErrorSafely,
} from "@/lib/security";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ idOrCode: string }> }
) {
  const rateLimitResponse = enforceRateLimit(
    request,
    { burstLimit: 30, hourlyLimit: 200 },
    "cases-get"
  );
  if (rateLimitResponse) return rateLimitResponse;

  try {
    const sessionUser = await getServerSessionUser(request);
    if (!sessionUser) {
      return NextResponse.json(
        { success: false, error: "Autentikasi diperlukan untuk melihat berkas perkara.", requiresAuth: true },
        { status: 401 }
      );
    }

    const { idOrCode } = await context.params;

    if (!idOrCode || idOrCode.length > 80 || !/^[a-zA-Z0-9_-]+$/.test(idOrCode)) {
      return NextResponse.json(
        { success: false, error: "Parameter ID atau Kode Perkara tidak valid." },
        { status: 400 }
      );
    }

    const repository = getCaseRepository(sessionUser.id);
    let caseData = await repository.getCaseByCode(idOrCode);
    if (!caseData) {
      caseData = await repository.getCaseById(idOrCode);
    }

    if (!caseData) {
      return NextResponse.json(
        {
          success: false,
          error: "Perkara tidak ditemukan atau telah dihapus.",
        },
        { status: 404 }
      );
    }

    // BOLA/IDOR Check: Isolasi multi-tenant ketat berdasarkan identitas pemilik perkara
    if (!caseData.caseRecord.userId || caseData.caseRecord.userId !== sessionUser.id) {
      return NextResponse.json(
        {
          success: false,
          error: "Akses ditolak. Anda tidak memiliki izin untuk melihat perkara ini.",
        },
        { status: 403 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        data: caseData,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error: unknown) {
    logServerErrorSafely("HAKKU API cases/[id] GET", error);
    return NextResponse.json(
      { success: false, error: "Gagal memuat data perkara dari server." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ idOrCode: string }> }
) {
  const originError = enforceSameOriginForMutation(request);
  if (originError) return originError;

  const rateLimitResponse = enforceRateLimit(
    request,
    { burstLimit: 20, hourlyLimit: 120 },
    "cases-update"
  );
  if (rateLimitResponse) return rateLimitResponse;

  const sizeError = assertJsonBodySize(request, 16 * 1024);
  if (sizeError) return sizeError;

  try {
    const sessionUser = await getServerSessionUser(request);
    if (!sessionUser) {
      return NextResponse.json(
        { success: false, error: "Autentikasi diperlukan untuk mengubah status perkara.", requiresAuth: true },
        { status: 401 }
      );
    }

    const { idOrCode } = await context.params;
    if (!idOrCode || idOrCode.length > 80 || !/^[a-zA-Z0-9_-]+$/.test(idOrCode)) {
      return NextResponse.json(
        { success: false, error: "Parameter ID atau Kode Perkara tidak valid." },
        { status: 400 }
      );
    }

    const body = await readBoundedJson(request, 128 * 1024);
    const parsed = UpdateCaseStatusSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Status perkara tidak valid." },
        { status: 400 }
      );
    }

    const repository = getCaseRepository(sessionUser.id);
    const existingCase =
      (await repository.getCaseByCode(idOrCode)) ||
      (await repository.getCaseById(idOrCode));

    if (!existingCase) {
      return NextResponse.json(
        { success: false, error: "Perkara tidak ditemukan." },
        { status: 404 }
      );
    }

    // BOLA/IDOR Check: Pastikan yang mengubah status adalah pemilik perkara
    if (!existingCase.caseRecord.userId || existingCase.caseRecord.userId !== sessionUser.id) {
      return NextResponse.json(
        {
          success: false,
          error: "Akses ditolak. Anda tidak memiliki izin untuk mengubah status perkara ini.",
        },
        { status: 403 }
      );
    }

    const updated = await repository.updateCaseStatus(idOrCode, parsed.data.status);

    return NextResponse.json({
      success: true,
      data: updated,
    });
  } catch (error: unknown) {
    logServerErrorSafely("HAKKU API cases/[id] PATCH", error);
    return NextResponse.json(
      { success: false, error: "Gagal memperbarui status perkara." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ idOrCode: string }> }
) {
  const originError = enforceSameOriginForMutation(request);
  if (originError) return originError;

  const rateLimitResponse = enforceRateLimit(
    request,
    { burstLimit: 15, hourlyLimit: 60 },
    "cases-delete"
  );
  if (rateLimitResponse) return rateLimitResponse;

  try {
    const sessionUser = await getServerSessionUser(request);
    if (!sessionUser) {
      return NextResponse.json(
        { success: false, error: "Autentikasi diperlukan untuk menghapus perkara.", requiresAuth: true },
        { status: 401 }
      );
    }

    const { idOrCode } = await context.params;

    if (!idOrCode || idOrCode.length > 80 || !/^[a-zA-Z0-9_-]+$/.test(idOrCode)) {
      return NextResponse.json(
        { success: false, error: "Parameter ID atau Kode Perkara tidak valid." },
        { status: 400 }
      );
    }

    const repository = getCaseRepository(sessionUser.id);
    const existingCase =
      (await repository.getCaseByCode(idOrCode)) ||
      (await repository.getCaseById(idOrCode));

    if (!existingCase) {
      return NextResponse.json(
        {
          success: false,
          error: "Perkara tidak ditemukan atau telah dihapus.",
        },
        { status: 404 }
      );
    }

    // BOLA/IDOR Check: Hanya pemilik perkara yang berhak menghapus data (Hak Atas Penghapusan UU PDP)
    if (!existingCase.caseRecord.userId || existingCase.caseRecord.userId !== sessionUser.id) {
      return NextResponse.json(
        {
          success: false,
          error: "Akses ditolak. Anda tidak memiliki hak untuk menghapus perkara ini.",
        },
        { status: 403 }
      );
    }

    const deleted = await repository.deleteCase(idOrCode);

    return NextResponse.json({
      success: deleted,
      message: "Data perkara dan seluruh lampiran berhasil dihapus secara permanen.",
    });
  } catch (error: unknown) {
    logServerErrorSafely("HAKKU API cases/[id] DELETE", error);
    return NextResponse.json(
      { success: false, error: "Gagal menghapus perkara dari server." },
      { status: 500 }
    );
  }
}
