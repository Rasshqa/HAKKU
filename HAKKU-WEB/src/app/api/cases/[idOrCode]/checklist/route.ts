import { readBoundedJson } from "@/lib/security";
import { NextRequest, NextResponse } from "next/server";
import { ToggleChecklistInputSchema } from "@/modules/db/types";
import { getCaseRepository } from "@/modules/db/repository";
import { getServerSessionUser } from "@/lib/auth/server";
import { enforceRateLimit } from "@/lib/rate-limiter";
import {
  assertJsonBodySize,
  enforceSameOriginForMutation,
  logServerErrorSafely,
} from "@/lib/security";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ idOrCode: string }> }
) {
  const originError = enforceSameOriginForMutation(request);
  if (originError) return originError;

  const rateLimitResponse = enforceRateLimit(
    request,
    { burstLimit: 30, hourlyLimit: 180 },
    "cases-checklist"
  );
  if (rateLimitResponse) return rateLimitResponse;

  const sizeError = assertJsonBodySize(request, 16 * 1024);
  if (sizeError) return sizeError;

  try {
    const sessionUser = await getServerSessionUser(request);
    if (!sessionUser) {
      return NextResponse.json(
        { success: false, error: "Autentikasi diperlukan untuk memperbarui checklist perkara.", requiresAuth: true },
        { status: 401 }
      );
    }

    const { idOrCode } = await context.params;

    if (!idOrCode || idOrCode.length > 80 || !/^[a-zA-Z0-9_-]+$/.test(idOrCode)) {
      return NextResponse.json(
        { success: false, error: "Parameter ID perkara tidak valid." },
        { status: 400 }
      );
    }

    const rawBody = await readBoundedJson(request, 128 * 1024);
    const parseResult = ToggleChecklistInputSchema.safeParse(rawBody);

    if (!parseResult.success) {
      return NextResponse.json(
        { success: false, error: "Payload toggle checklist tidak valid." },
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
          error: "Perkara atau item checklist tidak ditemukan.",
        },
        { status: 404 }
      );
    }

    // BOLA/IDOR Check
    if (!existingCase.caseRecord.userId || existingCase.caseRecord.userId !== sessionUser.id) {
      return NextResponse.json(
        {
          success: false,
          error: "Akses ditolak. Anda tidak memiliki izin untuk mengubah checklist perkara ini.",
        },
        { status: 403 }
      );
    }

    const updated = await repository.toggleChecklistItem(
      idOrCode,
      parseResult.data.itemKey,
      parseResult.data.isCompleted
    );

    if (!updated) {
      return NextResponse.json(
        {
          success: false,
          error: "Perkara atau item checklist tidak ditemukan.",
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Status checklist berhasil diperbarui.",
    });
  } catch (error: unknown) {
    logServerErrorSafely("HAKKU API cases/checklist PATCH", error);
    return NextResponse.json(
      { success: false, error: "Gagal memperbarui status checklist di server." },
      { status: 500 }
    );
  }
}
