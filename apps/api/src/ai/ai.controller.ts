import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  askAiSchema,
  aiRecommendationIdParamSchema,
  ingestDocumentSchema,
  listAiConversationsQuerySchema,
  listAiRecommendationsQuerySchema,
  mcpRequestSchema,
  projectAiParamSchema,
  updateAiRecommendationSchema,
  type AiRecommendationIdParam,
  type AskAiInput,
  type IngestDocumentInput,
  type ListAiConversationsQuery,
  type ListAiRecommendationsQuery,
  type McpRequestInput,
  type ProjectAiParam,
  type UpdateAiRecommendationInput,
} from '@p01/schemas';
import { z } from 'zod';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { RATE_LIMITS } from '../common/rate-limits.js';
import { AiService } from './ai.service.js';

const conversationParamSchema = z.object({
  tenantId: z.uuid(),
  projectId: z.uuid(),
  conversationId: z.uuid(),
});

type ConversationParam = z.infer<typeof conversationParamSchema>;

@ApiTags('ai')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/ai')
@UseGuards(SessionGuard, TenantAccessGuard)
export class AiController {
  constructor(@Inject(AiService) private readonly ai: AiService) {}

  @Post('ask')
  @RequirePermission('ai:use')
  @Throttle({ default: RATE_LIMITS.ai })
  @ApiOperation({ summary: 'Ask the project assistant and persist the cited answer' })
  async ask(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectAiParamSchema)) params: ProjectAiParam,
    @Body(new ZodValidationPipe(askAiSchema)) body: AskAiInput,
  ) {
    return this.ai.ask(params.tenantId, user.id, params.projectId, {
      question: body.question,
      conversationId: body.conversationId,
      assistantKey: body.assistantKey,
      limit: body.limit,
    });
  }

  @Get('conversations')
  @RequirePermission('ai:use')
  @ApiOperation({ summary: 'List the current user AI conversations for a project' })
  async conversations(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectAiParamSchema)) params: ProjectAiParam,
    @Query(new ZodValidationPipe(listAiConversationsQuerySchema))
    query: ListAiConversationsQuery,
  ) {
    return {
      conversations: await this.ai.listConversations(
        params.tenantId,
        user.id,
        params.projectId,
        query.limit,
      ),
    };
  }

  @Get('conversations/:conversationId')
  @RequirePermission('ai:use')
  @ApiOperation({ summary: 'Get an AI conversation with messages and citations' })
  async conversation(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(conversationParamSchema)) params: ConversationParam,
  ) {
    return {
      conversation: await this.ai.getConversation(
        params.tenantId,
        user.id,
        params.conversationId,
      ),
    };
  }

  @Delete('conversations/:conversationId')
  @RequirePermission('ai:use')
  @ApiOperation({ summary: 'Archive an AI conversation' })
  async deleteConversation(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(conversationParamSchema)) params: ConversationParam,
  ) {
    await this.ai.deleteConversation(params.tenantId, user.id, params.conversationId);
    return { archived: true };
  }

  @Post('ingest')
  @RequirePermission('ai:use')
  @Throttle({ default: RATE_LIMITS.ai })
  @ApiOperation({ summary: 'Index a clean document version for retrieval' })
  async ingest(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectAiParamSchema)) params: ProjectAiParam,
    @Body(new ZodValidationPipe(ingestDocumentSchema)) body: IngestDocumentInput,
  ) {
    return {
      job: await this.ai.ingestDocument(
        params.tenantId,
        user.id,
        params.projectId,
        body.documentId,
        body.versionId,
      ),
    };
  }

  @Get('recommendations')
  @RequirePermission('ai:use')
  @ApiOperation({ summary: 'List AI recommendations and risks' })
  async recommendations(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectAiParamSchema)) params: ProjectAiParam,
    @Query(new ZodValidationPipe(listAiRecommendationsQuerySchema))
    query: ListAiRecommendationsQuery,
  ) {
    return {
      recommendations: await this.ai.listRecommendations(
        params.tenantId,
        user.id,
        params.projectId,
        { status: query.status, type: query.type, limit: query.limit },
      ),
    };
  }

  @Post('recommendations/generate')
  @HttpCode(200)
  @RequirePermission('ai:use')
  @Throttle({ default: RATE_LIMITS.ai })
  @ApiOperation({ summary: 'Generate deterministic recommendations from project signals' })
  async generateRecommendations(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectAiParamSchema)) params: ProjectAiParam,
  ) {
    return this.ai.generateRecommendations(params.tenantId, user.id, params.projectId);
  }

  @Patch('recommendations/:recommendationId')
  @RequirePermission('ai:use')
  @ApiOperation({ summary: 'Acknowledge, dismiss or action a recommendation' })
  async updateRecommendation(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(aiRecommendationIdParamSchema))
    params: AiRecommendationIdParam,
    @Body(new ZodValidationPipe(updateAiRecommendationSchema))
    body: UpdateAiRecommendationInput,
  ) {
    return {
      recommendation: await this.ai.updateRecommendation(
        params.tenantId,
        user.id,
        params.projectId,
        params.recommendationId,
        body.status,
      ),
    };
  }

  @Get('dashboard')
  @RequirePermission('ai:use')
  @ApiOperation({ summary: 'G09 intelligent dashboard indicators' })
  async dashboard(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectAiParamSchema)) params: ProjectAiParam,
  ) {
    return {
      dashboard: await this.ai.getDashboard(params.tenantId, user.id, params.projectId),
    };
  }

  @Get('ingestion')
  @RequirePermission('ai:use')
  @ApiOperation({ summary: 'List document ingestion jobs for the project' })
  async ingestion(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectAiParamSchema)) params: ProjectAiParam,
  ) {
    return {
      jobs: await this.ai.listIngestionJobs(params.tenantId, user.id, params.projectId),
    };
  }

  @Post('mcp')
  @HttpCode(200)
  @RequirePermission('ai:use')
  @Throttle({ default: RATE_LIMITS.ai })
  @ApiOperation({ summary: 'MCP JSON-RPC endpoint exposing project tools' })
  async mcp(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectAiParamSchema)) params: ProjectAiParam,
    @Body(new ZodValidationPipe(mcpRequestSchema)) body: McpRequestInput,
  ) {
    const response = await this.ai.mcp(params.tenantId, user.id, params.projectId, {
      jsonrpc: '2.0',
      id: body.id ?? null,
      method: body.method,
      params: body.params,
    });
    return response ?? { jsonrpc: '2.0', id: body.id ?? null, result: {} };
  }
}
