import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { createInvoice, listInvoices, updateInvoice } from '@p01/db';
import {
  createInvoiceSchema,
  invoiceIdParamSchema,
  listInvoicesQuerySchema,
  updateInvoiceSchema,
  type CreateInvoiceInput,
  type InvoiceIdParam,
  type ListInvoicesQuery,
  type UpdateInvoiceInput,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

const projectParamsSchema = invoiceIdParamSchema.pick({ tenantId: true, projectId: true });

@ApiTags('invoices')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/invoices')
@UseGuards(SessionGuard, TenantAccessGuard)
export class InvoicesController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('finance:read')
  @ApiOperation({ summary: 'List project invoices' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<InvoiceIdParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(listInvoicesQuerySchema)) query: ListInvoicesQuery,
  ) {
    return listInvoices(this.db, params.tenantId, user.id, params.projectId, query);
  }

  @Post()
  @RequirePermission('finance:manage')
  @ApiOperation({ summary: 'Create a project invoice' })
  async create(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<InvoiceIdParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(createInvoiceSchema)) body: CreateInvoiceInput,
  ) {
    return {
      invoice: await createInvoice(this.db, params.tenantId, user.id, params.projectId, body),
    };
  }

  @Patch(':invoiceId')
  @RequirePermission('finance:manage')
  @ApiOperation({ summary: 'Update a project invoice' })
  async update(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(invoiceIdParamSchema)) params: InvoiceIdParam,
    @Body(new ZodValidationPipe(updateInvoiceSchema)) body: UpdateInvoiceInput,
  ) {
    return {
      invoice: await updateInvoice(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.invoiceId,
        body,
      ),
    };
  }
}
