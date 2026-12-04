import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUserEntity } from '../auth/types/authenticated-user.type';
import type {
  LabOrderDTO,
  CreateLabOrderRequest,
  UpdateLabOrderRequest,
  RecordLabResultRequest,
  UpdateLabResultRequest,
  CollectSampleRequest,
  RequestedLabTestDTO,
} from '@mcms/contracts';
import {
  LabOrderPriority,
  LabOrderStatus,
  LabSampleStatus,
} from '@prisma/client';
import type { TenantContext } from '../common/tenant/tenant-context.interface';

const REQUESTED_TESTS_PREFIX = '[Requested Tests: ';

function serializeRequestedTests(
  tests: CreateLabOrderRequest['tests'] | undefined,
  clinicalNotes?: string | null,
): string | null {
  const cleanNotes = clinicalNotes?.trim() || '';
  if (!tests || tests.length === 0) {
    return cleanNotes || null;
  }
  const encoded = tests
    .map((t) => {
      const cat = t.testCategory?.trim() ? ` | ${t.testCategory.trim()}` : '';
      return `${t.testName.trim()}${cat}`;
    })
    .join('; ');
  const tag = `${REQUESTED_TESTS_PREFIX}${encoded}]`;
  return cleanNotes ? `${tag}\n${cleanNotes}` : tag;
}

function parseRequestedTestsAndNotes(rawNotes: string | null): {
  requestedTests: RequestedLabTestDTO[];
  clinicalNotes: string | null;
} {
  if (!rawNotes) {
    return { requestedTests: [], clinicalNotes: null };
  }
  if (!rawNotes.startsWith(REQUESTED_TESTS_PREFIX)) {
    return { requestedTests: [], clinicalNotes: rawNotes };
  }
  const endIdx = rawNotes.indexOf(']');
  if (endIdx === -1) {
    return { requestedTests: [], clinicalNotes: rawNotes };
  }
  const inside = rawNotes.slice(REQUESTED_TESTS_PREFIX.length, endIdx);
  const rest = rawNotes.slice(endIdx + 1).trim();
  const requestedTests: RequestedLabTestDTO[] = inside
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [name, cat] = part.split('|').map((s) => s.trim());
      return {
        testName: name ?? part,
        testCategory: cat || null,
      };
    });

  return {
    requestedTests,
    clinicalNotes: rest || null,
  };
}

@Injectable()
export class LabsService {
  constructor(private readonly prisma: PrismaService) {}

  private ensureTenantAccess(
    orderTenantId: string,
    ctx: TenantContext,
  ): void {
    if (!ctx.isSuperAdmin && ctx.tenantId && orderTenantId !== ctx.tenantId) {
      throw new ForbiddenException('Access denied to this laboratory order');
    }
  }

  private async resolveUserDisplayNames(
    userIds: Array<string | null | undefined>,
  ): Promise<Map<string, string>> {
    const uniqueIds = Array.from(
      new Set(userIds.filter((id): id is string => Boolean(id))),
    );
    if (uniqueIds.length === 0) {
      return new Map();
    }
    const users = await this.prisma.user.findMany({
      where: { id: { in: uniqueIds } },
      select: { id: true, displayName: true },
    });
    return new Map(users.map((u) => [u.id, u.displayName]));
  }

  private mapToDTO(
    o: {
      id: string;
      tenantId: string;
      branchId: string;
      patientId: string;
      orderingDoctorId: string;
      orderNumber: string;
      priority: string;
      status: string;
      clinicalNotes: string | null;
      orderedAt: Date;
      patient: {
        fullName: string;
        pid: string;
        gender: string;
        dateOfBirth: Date | null;
        phoneNumber: string | null;
        email: string | null;
        address: string | null;
        city: string | null;
        bloodType: string | null;
        allergies: string | null;
      };
      orderingDoctor: {
        displayName: string;
      };
      samples: Array<{
        id: string;
        sampleId: string;
        sampleType: string;
        tubeType: string | null;
        status: string;
        collectedById: string | null;
        collectedAt: Date | null;
        receivedById: string | null;
        receivedAt: Date | null;
      }>;
      results: Array<{
        id: string;
        testName: string;
        testCategory: string | null;
        value: string;
        unit: string | null;
        referenceRange: string | null;
        isAbnormal: boolean;
        performedById: string | null;
        performedAt: Date;
        verifiedById: string | null;
        verifiedAt: Date | null;
        notes: string | null;
      }>;
      branch?: { name: string } | null;
    },
    userNames: Map<string, string>,
  ): LabOrderDTO {
    const { requestedTests, clinicalNotes } = parseRequestedTestsAndNotes(
      o.clinicalNotes,
    );

    return {
      id: o.id,
      tenantId: o.tenantId,
      branchId: o.branchId,
      branchName: o.branch?.name ?? null,
      patientId: o.patientId,
      patientName: o.patient.fullName,
      patientPid: o.patient.pid,
      patientGender: o.patient.gender,
      patientDateOfBirth: o.patient.dateOfBirth?.toISOString() ?? null,
      patientPhone: o.patient.phoneNumber ?? null,
      patientEmail: o.patient.email ?? null,
      patientAddress: o.patient.address ?? null,
      patientCity: o.patient.city ?? null,
      patientBloodType: o.patient.bloodType ?? null,
      patientAllergies: o.patient.allergies ?? null,
      orderingDoctorId: o.orderingDoctorId,
      orderingDoctorName: o.orderingDoctor.displayName,
      orderNumber: o.orderNumber,
      priority: o.priority,
      status: o.status,
      clinicalNotes,
      requestedTests,
      orderedAt: o.orderedAt.toISOString(),
      samples: o.samples.map((s) => ({
        id: s.id,
        sampleId: s.sampleId,
        sampleType: s.sampleType,
        tubeType: s.tubeType,
        status: s.status,
        collectedByName: s.collectedById
          ? (userNames.get(s.collectedById) ?? null)
          : null,
        collectedAt: s.collectedAt?.toISOString() ?? null,
        receivedByName: s.receivedById
          ? (userNames.get(s.receivedById) ?? null)
          : null,
        receivedAt: s.receivedAt?.toISOString() ?? null,
      })),
      results: o.results.map((r) => ({
        id: r.id,
        testName: r.testName,
        testCategory: r.testCategory,
        value: r.value,
        unit: r.unit,
        referenceRange: r.referenceRange,
        isAbnormal: r.isAbnormal,
        performedById: r.performedById,
        performedByName: r.performedById
          ? (userNames.get(r.performedById) ?? null)
          : null,
        performedAt: r.performedAt.toISOString(),
        verifiedById: r.verifiedById,
        verifiedByName: r.verifiedById
          ? (userNames.get(r.verifiedById) ?? null)
          : null,
        verifiedAt: r.verifiedAt?.toISOString() ?? null,
        notes: r.notes,
      })),
    };
  }

  private readonly orderInclude = {
    patient: {
      select: {
        fullName: true,
        pid: true,
        gender: true,
        dateOfBirth: true,
        phoneNumber: true,
        email: true,
        address: true,
        city: true,
        bloodType: true,
        allergies: true,
      },
    },
    orderingDoctor: { select: { displayName: true } },
    branch: { select: { name: true } },
    samples: true,
    results: { orderBy: { performedAt: 'desc' as const } },
  };

  async getLabOrders(
    ctx: TenantContext,
    patientId?: string,
    status?: string,
  ): Promise<LabOrderDTO[]> {
    const { tenantId, branchId, isSuperAdmin } = ctx;
    if (!isSuperAdmin && !tenantId) {
      throw new ForbiddenException('Tenant context required');
    }

    const where: Record<string, unknown> = {};
    if (tenantId) where.tenantId = tenantId;
    if (patientId) {
      where.patientId = patientId;
    } else if (branchId) {
      where.branchId = branchId;
    }

    if (status) {
      const upper = status.toUpperCase();
      if (upper === 'PENDING') {
        where.status = {
          in: [
            LabOrderStatus.ORDERED,
            LabOrderStatus.SAMPLE_COLLECTED,
            LabOrderStatus.IN_LAB,
          ],
        };
      } else if (
        Object.values(LabOrderStatus).includes(upper as LabOrderStatus)
      ) {
        where.status = upper as LabOrderStatus;
      }
    }

    const orders = await this.prisma.labOrder.findMany({
      where: where as any,
      include: this.orderInclude,
      orderBy: { orderedAt: 'desc' },
    });

    const userIds: Array<string | null> = [];
    for (const o of orders) {
      for (const s of o.samples) {
        userIds.push(s.collectedById, s.receivedById);
      }
      for (const r of o.results) {
        userIds.push(r.performedById, r.verifiedById);
      }
    }
    const userNames = await this.resolveUserDisplayNames(userIds);

    return orders.map((o) => this.mapToDTO(o, userNames));
  }

  async getLabOrderById(id: string, ctx: TenantContext): Promise<LabOrderDTO> {
    const order = await this.prisma.labOrder.findUnique({
      where: { id },
      include: this.orderInclude,
    });

    if (!order) {
      throw new NotFoundException(`Lab order ${id} not found`);
    }

    this.ensureTenantAccess(order.tenantId, ctx);

    const userIds: Array<string | null> = [];
    for (const s of order.samples) {
      userIds.push(s.collectedById, s.receivedById);
    }
    for (const r of order.results) {
      userIds.push(r.performedById, r.verifiedById);
    }
    const userNames = await this.resolveUserDisplayNames(userIds);

    return this.mapToDTO(order, userNames);
  }

  async createLabOrder(
    dto: CreateLabOrderRequest,
    ctx: TenantContext,
    user: AuthenticatedUserEntity,
  ): Promise<LabOrderDTO> {
    const tenantId = ctx.tenantId ?? user.tenantId;
    const branchId =
      ctx.branchId ??
      user.userBranches.find((b) => b.isPrimary)?.branchId ??
      user.userBranches[0]?.branchId;

    if (!tenantId || !branchId) {
      throw new BadRequestException('Tenant and branch context required');
    }

    if (!dto.tests || dto.tests.length === 0) {
      throw new BadRequestException('At least one diagnostic test is required');
    }

    const patient = await this.prisma.patient.findUnique({
      where: { id: dto.patientId },
    });
    if (!patient || patient.tenantId !== tenantId) {
      throw new NotFoundException(
        `Patient ${dto.patientId} not found in this tenant`,
      );
    }

    const count = await this.prisma.labOrder.count({ where: { tenantId } });
    const orderNumber = `LAB-${String(count + 1).padStart(6, '0')}`;

    const uniqueSampleTypes = Array.from(
      new Set(dto.tests.map((t) => `${t.sampleType}|${t.tubeType ?? ''}`)),
    );

    const sampleCreates = uniqueSampleTypes.map((st, idx) => {
      const [sampleType, tubeType] = st.split('|');
      return {
        sampleId: `SMP-${Date.now().toString().slice(-5)}${idx + 1}`,
        sampleType: sampleType || 'Blood',
        tubeType: tubeType ? tubeType : null,
        status: LabSampleStatus.PENDING,
      };
    });

    const clinicalNotes = serializeRequestedTests(dto.tests, dto.clinicalNotes);

    const order = await this.prisma.labOrder.create({
      data: {
        tenantId,
        branchId,
        patientId: dto.patientId,
        orderingDoctorId: user.id,
        orderNumber,
        priority: (dto.priority as LabOrderPriority) ?? LabOrderPriority.ROUTINE,
        status: LabOrderStatus.ORDERED,
        clinicalNotes,
        samples: {
          create: sampleCreates,
        },
      },
      include: this.orderInclude,
    });

    return this.mapToDTO(order, new Map());
  }

  async updateLabOrder(
    id: string,
    dto: UpdateLabOrderRequest,
    ctx: TenantContext,
    user: AuthenticatedUserEntity,
  ): Promise<LabOrderDTO> {
    const order = await this.prisma.labOrder.findUnique({
      where: { id },
      include: { samples: true, results: true },
    });

    if (!order) {
      throw new NotFoundException(`Lab order ${id} not found`);
    }

    this.ensureTenantAccess(order.tenantId, ctx);

    if (order.status === LabOrderStatus.CANCELLED) {
      throw new BadRequestException('Cancelled lab orders cannot be updated');
    }

    if (order.status === LabOrderStatus.VERIFIED && dto.status && dto.status !== LabOrderStatus.VERIFIED) {
      throw new BadRequestException(
        'Verified lab orders are locked and cannot transition backwards',
      );
    }

    const updateData: Record<string, unknown> = {};

    if (dto.clinicalNotes !== undefined) {
      const { requestedTests } = parseRequestedTestsAndNotes(order.clinicalNotes);
      updateData.clinicalNotes = serializeRequestedTests(
        requestedTests.map((t) => ({
          testName: t.testName,
          ...(t.testCategory ? { testCategory: t.testCategory } : {}),
          sampleType: t.sampleType ?? 'Blood',
        })),
        dto.clinicalNotes,
      );
    }

    if (dto.status) {
      const nextStatus = dto.status.toUpperCase() as LabOrderStatus;
      if (!Object.values(LabOrderStatus).includes(nextStatus)) {
        throw new BadRequestException(`Invalid lab order status: ${dto.status}`);
      }

      if (nextStatus === LabOrderStatus.CANCELLED) {
        if (
          order.status === LabOrderStatus.RESULTED ||
          order.status === LabOrderStatus.VERIFIED
        ) {
          throw new BadRequestException(
            'Cannot cancel an order that already has diagnostic results',
          );
        }
      } else if (nextStatus === LabOrderStatus.IN_LAB) {
        if (
          order.status === LabOrderStatus.RESULTED ||
          order.status === LabOrderStatus.VERIFIED
        ) {
          throw new BadRequestException(
            'Order already has entered results and cannot revert to IN_LAB',
          );
        }
        const now = new Date();
        for (const smp of order.samples) {
          if (
            smp.status === LabSampleStatus.PENDING ||
            smp.status === LabSampleStatus.COLLECTED
          ) {
            await this.prisma.labSample.update({
              where: { id: smp.id },
              data: {
                status: LabSampleStatus.IN_LAB,
                collectedById: smp.collectedById ?? user.id,
                collectedAt: smp.collectedAt ?? now,
                receivedById: user.id,
                receivedAt: now,
              },
            });
          }
        }
      } else if (nextStatus === LabOrderStatus.RESULTED) {
        if (order.results.length === 0) {
          throw new BadRequestException(
            'Cannot mark order as RESULTED before recording at least one result',
          );
        }
      } else if (nextStatus === LabOrderStatus.VERIFIED) {
        if (
          order.results.length === 0 ||
          order.results.some((r) => !r.verifiedAt)
        ) {
          throw new BadRequestException(
            'All recorded results must be verified before marking order VERIFIED',
          );
        }
      }

      updateData.status = nextStatus;
    }

    await this.prisma.labOrder.update({
      where: { id },
      data: updateData,
    });

    return this.getLabOrderById(id, ctx);
  }

  async collectSample(
    labOrderId: string,
    sampleId: string,
    dto: CollectSampleRequest,
    ctx: TenantContext,
    user: AuthenticatedUserEntity,
  ): Promise<LabOrderDTO> {
    const order = await this.prisma.labOrder.findUnique({
      where: { id: labOrderId },
      include: { samples: true },
    });

    if (!order) {
      throw new NotFoundException(`Lab order ${labOrderId} not found`);
    }

    this.ensureTenantAccess(order.tenantId, ctx);

    if (
      order.status === LabOrderStatus.CANCELLED ||
      order.status === LabOrderStatus.VERIFIED
    ) {
      throw new BadRequestException(
        `Cannot collect sample for order in ${order.status} status`,
      );
    }

    const targetSample = order.samples.find(
      (s) => s.id === sampleId || s.sampleId === sampleId,
    );
    if (!targetSample) {
      throw new NotFoundException(`Sample ${sampleId} not found in lab order`);
    }

    if (targetSample.status !== LabSampleStatus.PENDING) {
      throw new BadRequestException(
        `Sample ${targetSample.sampleId} is already ${targetSample.status}`,
      );
    }

    await this.prisma.labSample.update({
      where: { id: targetSample.id },
      data: {
        status: LabSampleStatus.COLLECTED,
        sampleType: dto.sampleType || targetSample.sampleType,
        tubeType: dto.tubeType ?? targetSample.tubeType,
        collectedById: user.id,
        collectedAt: new Date(),
      },
    });

    const remainingPending = order.samples.filter(
      (s) => s.id !== targetSample.id && s.status === LabSampleStatus.PENDING,
    );

    if (
      remainingPending.length === 0 &&
      order.status === LabOrderStatus.ORDERED
    ) {
      await this.prisma.labOrder.update({
        where: { id: labOrderId },
        data: { status: LabOrderStatus.SAMPLE_COLLECTED },
      });
    }

    return this.getLabOrderById(labOrderId, ctx);
  }

  async receiveSample(
    labOrderId: string,
    sampleId: string,
    ctx: TenantContext,
    user: AuthenticatedUserEntity,
  ): Promise<LabOrderDTO> {
    const order = await this.prisma.labOrder.findUnique({
      where: { id: labOrderId },
      include: { samples: true },
    });

    if (!order) {
      throw new NotFoundException(`Lab order ${labOrderId} not found`);
    }

    this.ensureTenantAccess(order.tenantId, ctx);

    if (
      order.status === LabOrderStatus.CANCELLED ||
      order.status === LabOrderStatus.VERIFIED
    ) {
      throw new BadRequestException(
        `Cannot receive sample for order in ${order.status} status`,
      );
    }

    const targetSample = order.samples.find(
      (s) => s.id === sampleId || s.sampleId === sampleId,
    );
    if (!targetSample) {
      throw new NotFoundException(`Sample ${sampleId} not found in lab order`);
    }

    if (
      targetSample.status === LabSampleStatus.IN_LAB ||
      targetSample.status === LabSampleStatus.COMPLETED
    ) {
      throw new BadRequestException(
        `Sample ${targetSample.sampleId} is already ${targetSample.status}`,
      );
    }

    const now = new Date();
    await this.prisma.labSample.update({
      where: { id: targetSample.id },
      data: {
        status: LabSampleStatus.IN_LAB,
        collectedById: targetSample.collectedById ?? user.id,
        collectedAt: targetSample.collectedAt ?? now,
        receivedById: user.id,
        receivedAt: now,
      },
    });

    if (
      order.status === LabOrderStatus.ORDERED ||
      order.status === LabOrderStatus.SAMPLE_COLLECTED
    ) {
      await this.prisma.labOrder.update({
        where: { id: labOrderId },
        data: { status: LabOrderStatus.IN_LAB },
      });
    }

    return this.getLabOrderById(labOrderId, ctx);
  }

  async recordResult(
    labOrderId: string,
    dto: RecordLabResultRequest,
    ctx: TenantContext,
    user: AuthenticatedUserEntity,
  ): Promise<LabOrderDTO> {
    const order = await this.prisma.labOrder.findUnique({
      where: { id: labOrderId },
      include: { samples: true, results: true },
    });

    if (!order) {
      throw new NotFoundException(`Lab order ${labOrderId} not found`);
    }

    this.ensureTenantAccess(order.tenantId, ctx);

    if (order.status === LabOrderStatus.CANCELLED) {
      throw new BadRequestException(
        'Cannot record results for a cancelled laboratory order',
      );
    }

    if (order.status === LabOrderStatus.VERIFIED) {
      throw new BadRequestException(
        'Order has already been verified and locked. Create a new order for follow-up testing.',
      );
    }

    const cleanTestName = dto.testName?.trim();
    const cleanValue = dto.value?.trim();
    if (!cleanTestName || !cleanValue) {
      throw new BadRequestException(
        'Both testName and measured value are required',
      );
    }

    const duplicate = order.results.find(
      (r) => r.testName.trim().toLowerCase() === cleanTestName.toLowerCase(),
    );
    if (duplicate) {
      throw new ConflictException(
        `A result for "${cleanTestName}" has already been recorded on order ${order.orderNumber}. Edit the existing finding instead.`,
      );
    }

    const now = new Date();
    await this.prisma.labResult.create({
      data: {
        labOrderId,
        testName: cleanTestName,
        testCategory: dto.testCategory?.trim() || null,
        value: cleanValue,
        unit: dto.unit?.trim() || null,
        referenceRange: dto.referenceRange?.trim() || null,
        isAbnormal: dto.isAbnormal ?? false,
        performedById: user.id,
        performedAt: now,
        notes: dto.notes?.trim() || null,
      },
    });

    for (const smp of order.samples) {
      if (smp.status !== LabSampleStatus.COMPLETED && smp.status !== LabSampleStatus.IN_LAB) {
        await this.prisma.labSample.update({
          where: { id: smp.id },
          data: {
            status: LabSampleStatus.IN_LAB,
            collectedById: smp.collectedById ?? user.id,
            collectedAt: smp.collectedAt ?? now,
            receivedById: smp.receivedById ?? user.id,
            receivedAt: smp.receivedAt ?? now,
          },
        });
      }
    }

    await this.prisma.labOrder.update({
      where: { id: labOrderId },
      data: { status: LabOrderStatus.RESULTED },
    });

    return this.getLabOrderById(labOrderId, ctx);
  }

  async updateResult(
    labOrderId: string,
    resultId: string,
    dto: UpdateLabResultRequest,
    ctx: TenantContext,
    user: AuthenticatedUserEntity,
  ): Promise<LabOrderDTO> {
    const order = await this.prisma.labOrder.findUnique({
      where: { id: labOrderId },
      include: { results: true },
    });

    if (!order) {
      throw new NotFoundException(`Lab order ${labOrderId} not found`);
    }

    this.ensureTenantAccess(order.tenantId, ctx);

    if (order.status === LabOrderStatus.CANCELLED) {
      throw new BadRequestException(
        'Cannot update results for a cancelled order',
      );
    }

    const target = order.results.find((r) => r.id === resultId);
    if (!target) {
      throw new NotFoundException(
        `Result ${resultId} not found for lab order ${labOrderId}`,
      );
    }

    if (target.verifiedAt || order.status === LabOrderStatus.VERIFIED) {
      throw new BadRequestException(
        'Verified results are locked and cannot be edited',
      );
    }

    const nextTestName =
      dto.testName !== undefined ? dto.testName.trim() : target.testName;
    const nextValue =
      dto.value !== undefined ? dto.value.trim() : target.value;

    if (!nextTestName || !nextValue) {
      throw new BadRequestException(
        'Test name and measured value cannot be empty',
      );
    }

    const duplicate = order.results.find(
      (r) =>
        r.id !== resultId &&
        r.testName.trim().toLowerCase() === nextTestName.toLowerCase(),
    );
    if (duplicate) {
      throw new ConflictException(
        `Another result for "${nextTestName}" already exists on order ${order.orderNumber}`,
      );
    }

    await this.prisma.labResult.update({
      where: { id: resultId },
      data: {
        testName: nextTestName,
        testCategory:
          dto.testCategory !== undefined
            ? dto.testCategory?.trim() || null
            : target.testCategory,
        value: nextValue,
        unit: dto.unit !== undefined ? dto.unit?.trim() || null : target.unit,
        referenceRange:
          dto.referenceRange !== undefined
            ? dto.referenceRange?.trim() || null
            : target.referenceRange,
        isAbnormal:
          dto.isAbnormal !== undefined ? dto.isAbnormal : target.isAbnormal,
        notes:
          dto.notes !== undefined ? dto.notes?.trim() || null : target.notes,
        performedById: user.id,
        performedAt: new Date(),
      },
    });

    return this.getLabOrderById(labOrderId, ctx);
  }

  async verifyResult(
    labOrderId: string,
    resultId: string,
    ctx: TenantContext,
    user: AuthenticatedUserEntity,
  ): Promise<LabOrderDTO> {
    const order = await this.prisma.labOrder.findUnique({
      where: { id: labOrderId },
      include: { results: true, samples: true },
    });

    if (!order) {
      throw new NotFoundException(`Lab order ${labOrderId} not found`);
    }

    this.ensureTenantAccess(order.tenantId, ctx);

    if (order.status === LabOrderStatus.CANCELLED) {
      throw new BadRequestException('Cannot verify a cancelled lab order');
    }

    const result = order.results.find((r) => r.id === resultId);
    if (!result) {
      throw new NotFoundException(
        `Result ${resultId} not found for lab order ${labOrderId}`,
      );
    }

    if (result.verifiedAt) {
      throw new BadRequestException(
        `Result for "${result.testName}" has already been verified`,
      );
    }

    const now = new Date();
    await this.prisma.labResult.update({
      where: { id: resultId },
      data: {
        verifiedById: user.id,
        verifiedAt: now,
      },
    });

    const unverifiedCount = order.results.filter(
      (r) => r.id !== resultId && !r.verifiedAt,
    ).length;

    if (unverifiedCount === 0) {
      await this.prisma.labOrder.update({
        where: { id: labOrderId },
        data: { status: LabOrderStatus.VERIFIED },
      });

      await this.prisma.labSample.updateMany({
        where: { labOrderId },
        data: {
          status: LabSampleStatus.COMPLETED,
          receivedById: user.id,
          receivedAt: now,
        },
      });
    }

    return this.getLabOrderById(labOrderId, ctx);
  }

  async verifyOrderResults(
    labOrderId: string,
    ctx: TenantContext,
    user: AuthenticatedUserEntity,
  ): Promise<LabOrderDTO> {
    const order = await this.prisma.labOrder.findUnique({
      where: { id: labOrderId },
      include: { results: true },
    });

    if (!order) {
      throw new NotFoundException(`Lab order ${labOrderId} not found`);
    }

    this.ensureTenantAccess(order.tenantId, ctx);

    if (order.status === LabOrderStatus.CANCELLED) {
      throw new BadRequestException('Cannot verify a cancelled lab order');
    }

    if (order.results.length === 0) {
      throw new BadRequestException(
        'Cannot verify an order with no recorded results',
      );
    }

    const unverified = order.results.filter((r) => !r.verifiedAt);
    if (unverified.length === 0) {
      throw new BadRequestException('All results on this order are already verified');
    }

    const now = new Date();
    await this.prisma.labResult.updateMany({
      where: { labOrderId, verifiedAt: null },
      data: { verifiedById: user.id, verifiedAt: now },
    });

    await this.prisma.labOrder.update({
      where: { id: labOrderId },
      data: { status: LabOrderStatus.VERIFIED },
    });

    await this.prisma.labSample.updateMany({
      where: { labOrderId },
      data: {
        status: LabSampleStatus.COMPLETED,
        receivedById: user.id,
        receivedAt: now,
      },
    });

    return this.getLabOrderById(labOrderId, ctx);
  }
}
