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
import { createContract, getContract, listContracts, updateContract } from '@p01/db';
import {
  contractIdParamSchema,
  createContractSchema,
  listContractsQuerySchema,
  updateContractSchema,
  type ContractIdParam,
  type CreateContractInput,
  type ListContractsQuery,
  type UpdateContractInput,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

const projectParamsSchema = contractIdParamSchema.pick({ tenantId: true, projectId: true });

@ApiTags('contracts')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/contracts')
@UseGuards(SessionGuard, TenantAccessGuard)
export class ContractsController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('project:read')
  @ApiOperation({ summary: 'List project contracts' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<ContractIdParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(listContractsQuerySchema)) query: ListContractsQuery,
  ) {
    return listContracts(this.db, params.tenantId, user.id, params.projectId, query);
  }

  @Post()
  @RequirePermission('project:update')
  @ApiOperation({ summary: 'Create a project contract' })
  async create(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<ContractIdParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(createContractSchema)) body: CreateContractInput,
  ) {
    return {
      contract: await createContract(this.db, params.tenantId, user.id, params.projectId, body),
    };
  }

  @Get(':contractId')
  @RequirePermission('project:read')
  @ApiOperation({ summary: 'Get a project contract' })
  async get(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(contractIdParamSchema)) params: ContractIdParam,
  ) {
    return {
      contract: await getContract(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.contractId,
      ),
    };
  }

  @Patch(':contractId')
  @RequirePermission('project:update')
  @ApiOperation({ summary: 'Update a project contract' })
  async update(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(contractIdParamSchema)) params: ContractIdParam,
    @Body(new ZodValidationPipe(updateContractSchema)) body: UpdateContractInput,
  ) {
    return {
      contract: await updateContract(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.contractId,
        body,
      ),
    };
  }
}
