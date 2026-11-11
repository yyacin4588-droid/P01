import { Body, Controller, Get, Inject, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { createPayment, listPayments } from '@p01/db';
import {
  createPaymentSchema,
  listPaymentsQuerySchema,
  paymentIdParamSchema,
  type CreatePaymentInput,
  type ListPaymentsQuery,
  type PaymentIdParam,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

const projectParamsSchema = paymentIdParamSchema.pick({ tenantId: true, projectId: true });

@ApiTags('payments')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/payments')
@UseGuards(SessionGuard, TenantAccessGuard)
export class PaymentsController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('finance:read')
  @ApiOperation({ summary: 'List project payments' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<PaymentIdParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(listPaymentsQuerySchema)) query: ListPaymentsQuery,
  ) {
    return listPayments(this.db, params.tenantId, user.id, params.projectId, query);
  }

  @Post()
  @RequirePermission('finance:manage')
  @ApiOperation({ summary: 'Record a payment against an invoice' })
  async create(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<PaymentIdParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(createPaymentSchema)) body: CreatePaymentInput,
  ) {
    return {
      payment: await createPayment(this.db, params.tenantId, user.id, params.projectId, body),
    };
  }
}
