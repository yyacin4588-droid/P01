import { describe, expect, it } from 'vitest';
import {
  acceptanceParticipantSchema,
  aiConversationIdParamSchema,
  aiRecommendationIdParamSchema,
  askAiSchema,
  attendeeSchema,
  bimPlannedActualQuerySchema,
  certificationLineSchema,
  checklistItemSchema,
  createAcceptanceSchema,
  createAiConversationSchema,
  createApiKeySchema,
  createBimModelSchema,
  createBimPointCloudSchema,
  createBimProgressRenderSchema,
  createCertificationSchema,
  createContractSchema,
  createDailyReportSchema,
  createDecisionSchema,
  createEquipmentSchema,
  createInvoiceSchema,
  createLabTestSchema,
  createLibraryResourceSchema,
  createMaintenanceSchema,
  createMaterialSchema,
  createObservationSchema,
  createPaymentSchema,
  createPenaltySchema,
  createPhotoSchema,
  createQuantitySchema,
  createScheduleActivitySchema,
  createScheduleDependencySchema,
  createSnagFromClashSchema,
  createStakeholderSchema,
  createStatementSchema,
  createStockItemSchema,
  createStockMovementSchema,
  createTaskSchema,
  createVideoSchema,
  createWarrantySchema,
  createWorkforceSchema,
  dateSchema,
  decimalAmountSchema,
  decisionTaskSchema,
  detectBimClashesSchema,
  ingestDocumentSchema,
  labTestMeasurementSchema,
  linkAcceptanceSnagSchema,
  listAiConversationsQuerySchema,
  listAiRecommendationsQuerySchema,
  listBimClashesQuerySchema,
  listBimElementsQuerySchema,
  listBimModelsQuerySchema,
  listContractsQuerySchema,
  listDailyReportsQuerySchema,
  listInvoicesQuerySchema,
  listMaintenanceQuerySchema,
  listMaterialsQuerySchema,
  listNotificationsQuerySchema,
  listPaymentsQuerySchema,
  listPenaltiesQuerySchema,
  listScheduleActivitiesQuerySchema,
  listStakeholdersQuerySchema,
  listTasksQuerySchema,
  listWhatsAppMessagesQuerySchema,
  listWorkforceQuerySchema,
  mcpRequestSchema,
  notificationIdParamSchema,
  optionalDateSchema,
  percentSchema,
  projectAiParamSchema,
  releaseRetentionSchema,
  sendWhatsAppSchema,
  signedDecimalSchema,
  transitionCertificationSchema,
  transitionSnagSchema,
  transitionStatementSchema,
  updateAcceptanceSchema,
  updateAiRecommendationSchema,
  updateBimClashSchema,
  updateBimModelSchema,
  updateCertificationSchema,
  updateContractSchema,
  updateDailyReportSchema,
  updateDecisionSchema,
  updateEquipmentSchema,
  updateInvoiceSchema,
  updateLabTestSchema,
  updateLibraryResourceSchema,
  updateMaintenanceSchema,
  updateMaterialSchema,
  updateMeetingSchema,
  updateObservationSchema,
  updatePenaltySchema,
  updateQualityCheckSchema,
  updateQuantitySchema,
  updateScheduleActivitySchema,
  updateSnagSchema,
  updateStakeholderSchema,
  updateStockItemSchema,
  updateTaskSchema,
  updateWarrantySchema,
  updateWorkforceSchema,
  upsertWhatsAppConfigSchema,
} from '../src/index';

const uid = (suffix: string): string => `0198f5a0-7a3c-7b2e-8c4d-123456789a${suffix}`;
const tenantId = uid('00');
const projectId = uid('01');
const userId = uid('02');
const fileId = uid('03');
const materialId = uid('04');
const quantityId = uid('05');
const stakeholderId = uid('06');
const invoiceId = uid('07');
const activityA = uid('08');
const activityB = uid('09');
const modelA = uid('10');
const modelB = uid('11');

const d1 = '2026-01-01T00:00:00.000Z';
const d2 = '2026-06-01T00:00:00.000Z';

describe('common primitives branches', () => {
  it('dateSchema accepts Date instances and strings, rejects garbage', () => {
    expect(dateSchema.parse(new Date(d1)).toISOString()).toBe(d1);
    expect(dateSchema.parse(d1).toISOString()).toBe(d1);
    expect(dateSchema.safeParse('not-a-date').success).toBe(false);
    expect(dateSchema.safeParse(42).success).toBe(false);
  });

  it('optionalDateSchema maps empty string and null to null and keeps real dates', () => {
    expect(optionalDateSchema.parse('')).toBeNull();
    expect(optionalDateSchema.parse(null)).toBeNull();
    expect(optionalDateSchema.parse(undefined)).toBeUndefined();
    expect(optionalDateSchema.parse(undefined)).toBeUndefined();
    expect(optionalDateSchema.parse(d1)).toEqual(new Date(d1));
    expect(optionalDateSchema.parse(new Date(d1))).toEqual(new Date(d1));
  });
});

describe('parties decimal schemas', () => {
  it('decimalAmountSchema normalizes numbers to 4dp strings and trims strings', () => {
    expect(decimalAmountSchema.parse(12.5)).toBe('12.5000');
    expect(decimalAmountSchema.parse(' 12.5 ')).toBe('12.5');
    expect(decimalAmountSchema.parse('0')).toBe('0');
    expect(decimalAmountSchema.safeParse('-1').success).toBe(false);
    expect(decimalAmountSchema.safeParse('abc').success).toBe(false);
    expect(decimalAmountSchema.safeParse('1.12345').success).toBe(false);
  });

  it('signedDecimalSchema accepts negative amounts in both input shapes', () => {
    expect(signedDecimalSchema.parse(-3.25)).toBe('-3.2500');
    expect(signedDecimalSchema.parse(' -5 ')).toBe('-5');
    expect(signedDecimalSchema.safeParse('5.12345').success).toBe(false);
  });

  it('percentSchema accepts bounds and rejects out-of-range or malformed values', () => {
    expect(percentSchema.parse(55)).toBe('55');
    expect(percentSchema.parse(' 55.5 ')).toBe('55.5');
    expect(percentSchema.parse('100')).toBe('100');
    expect(percentSchema.parse('0')).toBe('0');
    expect(percentSchema.safeParse('101').success).toBe(false);
    expect(percentSchema.safeParse('1234').success).toBe(false);
    expect(percentSchema.safeParse('-1').success).toBe(false);
  });
});

describe('parties stakeholder and contract schemas', () => {
  it('createStakeholder applies defaults; update requires at least one field', () => {
    const parsed = createStakeholderSchema.parse({ code: 'STK-001', name: 'Entreprise Alpha' });
    expect(parsed.type).toBe('contractor');
    expect(parsed.isActive).toBe(true);
    expect(updateStakeholderSchema.safeParse({}).success).toBe(false);
    expect(updateStakeholderSchema.parse({ name: 'Beta' })).toEqual({ name: 'Beta' });
    expect(listStakeholdersQuerySchema.parse({ search: 'béton', active: 'true' })).toMatchObject({
      page: 1,
      search: 'béton',
    });
  });

  it('createContract validates the end-start ordering in all branches', () => {
    const base = {
      stakeholderId,
      reference: 'CTR-001',
      title: 'Works contract',
      amount: '10000',
      startDate: d1,
    };
    expect(createContractSchema.parse(base)).toMatchObject({ type: 'works', status: 'draft' });
    // No end date (nullable optional) satisfies the refine's first branch.
    expect(createContractSchema.parse({ ...base, endDate: null }).endDate).toBeNull();
    expect(createContractSchema.parse({ ...base, endDate: '' }).endDate).toBeNull();
    expect(
      createContractSchema.safeParse({ ...base, endDate: '2025-01-01T00:00:00.000Z' }).success,
    ).toBe(false);
    expect(updateContractSchema.safeParse({}).success).toBe(false);
    expect(updateContractSchema.parse({ title: 'Avenant' })).toEqual({ title: 'Avenant' });
    expect(listContractsQuerySchema.parse({ search: 'works', stakeholderId })).toMatchObject({
      stakeholderId,
    });
  });
});

describe('ai schemas', () => {
  it('parses param, conversation, ask and recommendation schemas', () => {
    expect(aiConversationIdParamSchema.parse({ tenantId, conversationId: userId })).toBeTruthy();
    expect(aiConversationIdParamSchema.safeParse({ tenantId, conversationId: 'x' }).success).toBe(
      false,
    );
    expect(projectAiParamSchema.parse({ tenantId, projectId })).toBeTruthy();
    expect(
      aiRecommendationIdParamSchema.parse({ tenantId, projectId, recommendationId: quantityId }),
    ).toBeTruthy();

    expect(createAiConversationSchema.parse({ title: 'Suivi' })).toEqual({ title: 'Suivi' });
    expect(
      createAiConversationSchema.parse({ title: 'Suivi', projectId: null, assistantKey: 'site' }),
    ).toMatchObject({ assistantKey: 'site' });
    expect(listAiConversationsQuerySchema.parse({ limit: '10' })).toMatchObject({ limit: 10 });
    expect(listAiConversationsQuerySchema.safeParse({ limit: 201 }).success).toBe(false);

    expect(askAiSchema.parse({ question: 'Quelles réserves ?' })).toMatchObject({
      question: 'Quelles réserves ?',
    });
    expect(askAiSchema.safeParse({ question: 'x' }).success).toBe(false);

    expect(updateAiRecommendationSchema.parse({ status: 'acknowledged' })).toEqual({
      status: 'acknowledged',
    });
    expect(updateAiRecommendationSchema.safeParse({ status: 'bogus' }).success).toBe(false);
    expect(
      listAiRecommendationsQuerySchema.parse({
        status: 'new',
        type: 'alert',
        severity: 'info',
        limit: '5',
      }),
    ).toMatchObject({
      limit: 5,
    });
    expect(ingestDocumentSchema.parse({ documentId: fileId, versionId: userId })).toBeTruthy();
  });

  it('parses MCP requests with string, number, null and absent ids', () => {
    expect(mcpRequestSchema.parse({ jsonrpc: '2.0', method: 'tools/list' })).toMatchObject({
      method: 'tools/list',
    });
    expect(
      mcpRequestSchema.parse({ jsonrpc: '2.0', id: 3, method: 'ping', params: {} }),
    ).toMatchObject({ id: 3 });
    expect(mcpRequestSchema.parse({ jsonrpc: '2.0', id: null, method: 'ping' })).toMatchObject({
      id: null,
    });
    expect(mcpRequestSchema.safeParse({ jsonrpc: '1.0', method: 'ping' }).success).toBe(false);
  });

  it('parses WhatsApp config and message queries', () => {
    const parsed = upsertWhatsAppConfigSchema.parse({
      phoneNumberId: '123456',
      businessAccountId: '7890',
      displayPhone: '+212600000000',
    });
    expect(parsed.displayPhone).toBe('+212600000000');
    expect(
      upsertWhatsAppConfigSchema.parse({
        phoneNumberId: '1',
        businessAccountId: '2',
        displayPhone: '+212600000000',
        accessToken: 'token-123456',
        templateNamespace: null,
        isActive: true,
      }),
    ).toMatchObject({ isActive: true });
    expect(
      listWhatsAppMessagesQuerySchema.parse({ direction: 'inbound', limit: '5' }),
    ).toMatchObject({
      limit: 5,
    });
  });

  it('sendWhatsAppSchema enforces body for text and templateName for template', () => {
    const phone = '+212612345678';
    // Text without body -> superRefine body issue.
    expect(sendWhatsAppSchema.safeParse({ toPhone: phone }).success).toBe(false);
    const text = sendWhatsAppSchema.parse({ toPhone: phone, body: 'Bonjour' });
    expect(text.messageType).toBe('text');
    expect(text.languageCode).toBe('ar');
    expect(text.parameters).toEqual([]);
    // Template without templateName -> superRefine templateName issue.
    expect(sendWhatsAppSchema.safeParse({ toPhone: phone, messageType: 'template' }).success).toBe(
      false,
    );
    const template = sendWhatsAppSchema.parse({
      toPhone: phone,
      messageType: 'template',
      templateName: 'snag_update',
      parameters: [{ text: 'R-12' }],
    });
    expect(template.parameters[0]).toEqual({ type: 'text', text: 'R-12' });
    // Explicit project, null project and invalid phone.
    expect(sendWhatsAppSchema.parse({ toPhone: phone, body: 'x', projectId }).projectId).toBe(
      projectId,
    );
    expect(
      sendWhatsAppSchema.parse({ toPhone: phone, body: 'x', projectId: null }).projectId,
    ).toBeNull();
    expect(sendWhatsAppSchema.safeParse({ toPhone: 'abc', body: 'x' }).success).toBe(false);
  });
});

describe('notification schemas', () => {
  it('transforms unreadOnly in both directions and validates the id param', () => {
    expect(listNotificationsQuerySchema.parse({ unreadOnly: 'true' }).unreadOnly).toBe(true);
    expect(listNotificationsQuerySchema.parse({ unreadOnly: 'false' }).unreadOnly).toBe(false);
    expect(listNotificationsQuerySchema.parse({}).unreadOnly).toBeUndefined();
    expect(listNotificationsQuerySchema.safeParse({ unreadOnly: 'yes' }).success).toBe(false);
    expect(notificationIdParamSchema.parse({ tenantId, notificationId: userId })).toBeTruthy();
  });
});

describe('operations schemas', () => {
  it('acceptance create/update and participant parse', () => {
    expect(acceptanceParticipantSchema.parse({ name: 'Client' })).toEqual({ name: 'Client' });
    const parsed = createAcceptanceSchema.parse({
      reference: 'ACC-001',
      title: 'Réception provisoire',
    });
    expect(parsed.type).toBe('provisional');
    expect(parsed.status).toBe('planned');
    expect(parsed.participants).toEqual([]);
    expect(updateAcceptanceSchema.safeParse({}).success).toBe(false);
    expect(updateAcceptanceSchema.parse({ title: 'Updated' })).toEqual({ title: 'Updated' });
    expect(linkAcceptanceSnagSchema.parse({ snagId: userId })).toEqual({ snagId: userId });
  });

  it('warranty create/update date ordering covers every refine branch', () => {
    const base = { reference: 'WAR-001', title: 'Parfaite achèvement', startDate: d1, endDate: d2 };
    expect(createWarrantySchema.parse(base).status).toBe('active');
    expect(createWarrantySchema.safeParse({ ...base, endDate: d1, startDate: d2 }).success).toBe(
      false,
    );
    // Update: empty fails the at-least-one refine.
    expect(updateWarrantySchema.safeParse({}).success).toBe(false);
    // Only title: second refine passes via startDate === undefined.
    expect(updateWarrantySchema.parse({ title: 'Garantie' })).toEqual({ title: 'Garantie' });
    // Only startDate: passes via endDate === undefined.
    expect(updateWarrantySchema.parse({ startDate: d1 })).toBeTruthy();
    // Only endDate: passes via startDate === undefined.
    expect(updateWarrantySchema.parse({ endDate: d2 })).toBeTruthy();
    // Both dates in order pass; inverted fails.
    expect(updateWarrantySchema.parse({ startDate: d1, endDate: d2 })).toBeTruthy();
    expect(updateWarrantySchema.safeParse({ startDate: d2, endDate: d1 }).success).toBe(false);
  });

  it('maintenance, library and api-key schemas parse with defaults and guards', () => {
    const maintenance = createMaintenanceSchema.parse({ reference: 'MNT-001', title: 'Pompe' });
    expect(maintenance.type).toBe('corrective');
    expect(maintenance.cost).toBe('0');
    expect(updateMaintenanceSchema.safeParse({}).success).toBe(false);
    expect(updateMaintenanceSchema.parse({ title: 'Updated' })).toEqual({ title: 'Updated' });
    expect(
      listMaintenanceQuerySchema.parse({ search: 'pompe', status: 'planned', type: 'preventive' }),
    ).toMatchObject({ page: 1, search: 'pompe', status: 'planned', type: 'preventive' });
    expect(listMaintenanceQuerySchema.safeParse({ status: 'bogus' }).success).toBe(false);

    const library = createLibraryResourceSchema.parse({ title: 'Guide DTR' });
    expect(library.category).toBe('guide');
    expect(library.status).toBe('published');
    expect(library.language).toBe('fr');
    expect(
      createLibraryResourceSchema.safeParse({ title: 'X', externalUrl: 'not a url' }).success,
    ).toBe(false);
    expect(
      createLibraryResourceSchema.parse({ title: 'X', externalUrl: 'https://example.com/g.pdf' })
        .externalUrl,
    ).toBe('https://example.com/g.pdf');
    expect(updateLibraryResourceSchema.safeParse({}).success).toBe(false);
    expect(updateLibraryResourceSchema.parse({ title: 'Y' })).toEqual({ title: 'Y' });

    expect(createApiKeySchema.parse({ name: 'CI' })).toEqual({ name: 'CI', scopes: [] });
    expect(createApiKeySchema.parse({ name: 'CI', scopes: ['project:read'] }).scopes).toEqual([
      'project:read',
    ]);
    expect(createApiKeySchema.safeParse({ name: 'CI', scopes: ['bogus:scope'] }).success).toBe(
      false,
    );
  });
});

describe('resources schemas', () => {
  it('material, stock item and movement schemas validate quantities', () => {
    const material = createMaterialSchema.parse({ code: 'MAT-001', name: 'Ciment', unit: 'kg' });
    expect(material.unitCost).toBe('0');
    expect(material.currency).toBe('MAD');
    expect(updateMaterialSchema.safeParse({}).success).toBe(false);
    expect(updateMaterialSchema.parse({ name: 'Ciment CPJ' })).toEqual({ name: 'Ciment CPJ' });

    const stock = createStockItemSchema.parse({ materialId });
    expect(stock.quantity).toBe('0');
    expect(stock.minQuantity).toBe('0');
    expect(updateStockItemSchema.safeParse({}).success).toBe(false);
    expect(updateStockItemSchema.parse({ location: 'Magasin chantier' })).toEqual({
      location: 'Magasin chantier',
    });

    const movement = createStockMovementSchema.parse({ type: 'in', quantity: '5', occurredAt: d1 });
    expect(movement.quantity).toBe('5');
    expect(
      createStockMovementSchema.safeParse({ type: 'in', quantity: '0', occurredAt: d1 }).success,
    ).toBe(false);
    expect(
      createStockMovementSchema.safeParse({ type: 'out', quantity: 0, occurredAt: d1 }).success,
    ).toBe(false);
  });

  it('equipment and workforce schemas cover defaults and date ordering', () => {
    const equipment = createEquipmentSchema.parse({ code: 'EQ-001', name: 'Grue' });
    expect(equipment.status).toBe('available');
    expect(equipment.ownership).toBe('owned');
    expect(updateEquipmentSchema.safeParse({}).success).toBe(false);
    expect(updateEquipmentSchema.parse({ name: 'Grue 2' })).toEqual({ name: 'Grue 2' });
    expect(listMaterialsQuerySchema.parse({ search: 'ciment' })).toMatchObject({
      search: 'ciment',
    });
    expect(listWorkforceQuerySchema.parse({})).toMatchObject({ page: 1 });

    const workforce = { name: 'Équipe A', headcount: 12, startDate: d1 };
    expect(createWorkforceSchema.parse(workforce).status).toBe('planned');
    expect(createWorkforceSchema.parse({ ...workforce, endDate: '' }).endDate).toBeNull();
    expect(createWorkforceSchema.parse({ ...workforce, endDate: d2 })).toBeTruthy();
    expect(
      createWorkforceSchema.safeParse({ ...workforce, endDate: '2025-01-01T00:00:00.000Z' })
        .success,
    ).toBe(false);
    expect(updateWorkforceSchema.safeParse({}).success).toBe(false);
    expect(updateWorkforceSchema.parse({ name: 'Équipe B' })).toEqual({ name: 'Équipe B' });
  });
});

describe('collaboration update schemas and task query transforms', () => {
  it('update schemas reject empty payloads and accept single fields', () => {
    for (const schema of [updateMeetingSchema, updateDecisionSchema, updateTaskSchema]) {
      expect(schema.safeParse({}).success).toBe(false);
    }
    expect(updateMeetingSchema.parse({ title: 'CR réunion' })).toEqual({ title: 'CR réunion' });
    expect(updateDecisionSchema.parse({ title: 'Décision' })).toEqual({ title: 'Décision' });
    expect(updateTaskSchema.parse({ title: 'Tâche' })).toEqual({ title: 'Tâche' });
    expect(createTaskSchema.parse({ reference: 'TSK-002', title: 'Commander' })).toMatchObject({
      status: 'todo',
    });
    expect(createDecisionSchema.parse({ reference: 'DEC-002', title: 'Valider' })).toMatchObject({
      status: 'open',
    });
    expect(decisionTaskSchema.parse({ assigneeId: userId, dueDate: d1 })).toMatchObject({
      priority: 'medium',
    });
  });

  it('listTasksQuery overdue transform covers boolean and string inputs', () => {
    expect(listTasksQuerySchema.parse({ overdue: true }).overdue).toBe(true);
    expect(listTasksQuerySchema.parse({ overdue: 'true' }).overdue).toBe(true);
    expect(listTasksQuerySchema.parse({ overdue: 'false' }).overdue).toBe(false);
    expect(listTasksQuerySchema.parse({ overdue: false }).overdue).toBe(false);
    expect(listTasksQuerySchema.safeParse({ overdue: 'yes' }).success).toBe(false);
  });
});

describe('planning schemas', () => {
  it('activity ordering refine and dependency self-reference guard', () => {
    const activity = {
      code: 'ACT-001',
      name: 'Couler dalle',
      startDate: d1,
      endDate: d2,
    };
    expect(createScheduleActivitySchema.parse(activity)).toMatchObject({ status: 'not_started' });
    expect(
      createScheduleActivitySchema.safeParse({ ...activity, endDate: d1, startDate: d2 }).success,
    ).toBe(false);
    expect(updateScheduleActivitySchema.safeParse({}).success).toBe(false);
    expect(updateScheduleActivitySchema.parse({ name: 'Dalle' })).toEqual({ name: 'Dalle' });
    expect(listScheduleActivitiesQuerySchema.parse({ search: 'dalle' })).toMatchObject({
      search: 'dalle',
    });

    expect(
      createScheduleDependencySchema.parse({ predecessorId: activityA, successorId: activityB }),
    ).toMatchObject({ type: 'FS', lagDays: 0 });
    expect(
      createScheduleDependencySchema.safeParse({ predecessorId: activityA, successorId: activityA })
        .success,
    ).toBe(false);
  });
});

describe('bim schemas', () => {
  it('model, clash, point-cloud and render schemas parse and guard', () => {
    expect(createBimModelSchema.parse({ fileId, name: 'Arch' })).toMatchObject({
      discipline: 'other',
    });
    expect(updateBimModelSchema.safeParse({}).success).toBe(false);
    expect(updateBimModelSchema.parse({ name: 'Struct' })).toEqual({ name: 'Struct' });
    expect(listBimModelsQuerySchema.parse({ search: 'arch' })).toMatchObject({ search: 'arch' });
    expect(listBimElementsQuerySchema.parse({}).page).toBe(1);
    expect(listBimClashesQuerySchema.parse({})).toMatchObject({ page: 1 });

    expect(detectBimClashesSchema.parse({ modelAId: modelA, modelBId: modelB })).toMatchObject({
      tolerance: 0.01,
      maxClashes: 1000,
    });
    expect(detectBimClashesSchema.safeParse({ modelAId: modelA, modelBId: modelA }).success).toBe(
      false,
    );
    expect(updateBimClashSchema.safeParse({}).success).toBe(false);
    expect(updateBimClashSchema.parse({ status: 'reviewed' })).toEqual({ status: 'reviewed' });

    expect(createSnagFromClashSchema.parse({})).toMatchObject({ priority: 'medium' });
    expect(createBimPointCloudSchema.parse({ fileId, name: 'Levé topo' })).toBeTruthy();

    expect(
      createBimProgressRenderSchema.parse({ name: 'Vidéo', startDate: d1, endDate: d2 }),
    ).toMatchObject({
      frameCount: 24,
      width: 640,
      height: 360,
    });
    expect(
      createBimProgressRenderSchema.safeParse({ name: 'Vidéo', startDate: d2, endDate: d1 })
        .success,
    ).toBe(false);

    expect(bimPlannedActualQuerySchema.parse({})).toMatchObject({ tolerance: 5 });
    expect(bimPlannedActualQuerySchema.parse({ date: '', tolerance: '12' })).toMatchObject({
      date: null,
      tolerance: 12,
    });
    expect(bimPlannedActualQuerySchema.safeParse({ tolerance: 51 }).success).toBe(false);
    expect(bimPlannedActualQuerySchema.safeParse({ modelId: 'not-a-uuid' }).success).toBe(false);
  });
});

describe('finance schemas', () => {
  it('quantity and certification schemas validate positive quantities and periods', () => {
    const quantity = createQuantitySchema.parse({
      code: 'QTY-001',
      description: 'Béton C25',
      unit: 'kg',
      contractQuantity: '10',
      unitPrice: '100',
    });
    expect(quantity.currency).toBe('MAD');
    expect(quantity.executedQuantity).toBe('0');
    expect(
      createQuantitySchema.safeParse({
        code: 'QTY-001',
        description: 'Béton',
        unit: 'kg',
        contractQuantity: '0',
        unitPrice: '100',
      }).success,
    ).toBe(false);
    expect(updateQuantitySchema.safeParse({}).success).toBe(false);
    expect(updateQuantitySchema.parse({ description: 'Béton CPJ' })).toEqual({
      description: 'Béton CPJ',
    });

    expect(certificationLineSchema.parse({ quantityId, quantity: '2' })).toEqual({
      quantityId,
      quantity: '2',
    });
    expect(certificationLineSchema.safeParse({ quantityId, quantity: 0 }).success).toBe(false);

    const certification = {
      reference: 'CRT-001',
      title: 'Travaux janvier',
      periodStart: d1,
      periodEnd: d2,
      lines: [{ quantityId, quantity: '2' }],
    };
    expect(createCertificationSchema.parse(certification)).toBeTruthy();
    expect(
      createCertificationSchema.safeParse({ ...certification, periodStart: d2, periodEnd: d1 })
        .success,
    ).toBe(false);
    expect(createCertificationSchema.safeParse({ ...certification, lines: [] }).success).toBe(
      false,
    );
    expect(updateCertificationSchema.safeParse({}).success).toBe(false);
    expect(updateCertificationSchema.parse({ title: 'Updated' })).toEqual({ title: 'Updated' });
    expect(transitionCertificationSchema.parse({ status: 'submitted' })).toEqual({
      status: 'submitted',
    });
  });

  it('statement, invoice, payment and penalty schemas parse with defaults', () => {
    const statement = {
      reference: 'STM-001',
      periodStart: d1,
      periodEnd: d2,
      certificationIds: [quantityId],
    };
    expect(createStatementSchema.parse(statement)).toMatchObject({ retentionRate: '5' });
    expect(
      createStatementSchema.safeParse({ ...statement, periodStart: d2, periodEnd: d1 }).success,
    ).toBe(false);
    expect(transitionStatementSchema.parse({ status: 'approved' })).toEqual({ status: 'approved' });

    const invoice = createInvoiceSchema.parse({
      stakeholderId,
      reference: 'INV-001',
      title: 'Facture 1',
      invoiceDate: d1,
      amount: '1000',
    });
    expect(invoice.status).toBe('received');
    expect(
      createInvoiceSchema.safeParse({
        stakeholderId,
        reference: 'INV-001',
        title: 'Facture',
        invoiceDate: d1,
        amount: '0',
      }).success,
    ).toBe(false);
    expect(updateInvoiceSchema.safeParse({}).success).toBe(false);
    expect(updateInvoiceSchema.parse({ title: 'Facture corrigée' })).toEqual({
      title: 'Facture corrigée',
    });
    expect(listInvoicesQuerySchema.parse({})).toMatchObject({ page: 1 });

    const payment = createPaymentSchema.parse({
      invoiceId,
      reference: 'PAY-001',
      paymentDate: d1,
      amount: '500',
    });
    expect(payment.method).toBe('bank_transfer');
    expect(payment.status).toBe('completed');
    expect(listPaymentsQuerySchema.parse({})).toMatchObject({ page: 1 });
    expect(listPenaltiesQuerySchema.parse({})).toMatchObject({ page: 1 });

    expect(releaseRetentionSchema.parse({})).toEqual({});
    expect(releaseRetentionSchema.parse({ note: 'Levée' })).toEqual({ note: 'Levée' });

    const penalty = createPenaltySchema.parse({
      stakeholderId,
      reference: 'PEN-001',
      reason: 'Retard livraison',
      amount: '250',
      appliedDate: d1,
    });
    expect(penalty.status).toBe('draft');
    expect(updatePenaltySchema.safeParse({}).success).toBe(false);
    expect(updatePenaltySchema.parse({ reason: 'Retard majeur' })).toEqual({
      reason: 'Retard majeur',
    });
  });
});

describe('field branches: coordinates, media attachments, calendar dates, lab tests', () => {
  it('photo GPS accepts numeric and string coordinates and rejects out-of-range values', () => {
    const ok = createPhotoSchema.parse({
      fileId,
      snagId: userId,
      gpsLatitude: 45.5,
      gpsLongitude: ' -7.25 ',
    });
    expect(ok.gpsLatitude).toBe('45.5');
    expect(ok.gpsLongitude).toBe('-7.25');
    for (const bad of ['91', '-91', 'abc', '45.1234567']) {
      expect(
        createPhotoSchema.safeParse({ fileId, snagId: userId, gpsLatitude: bad }).success,
      ).toBe(false);
    }
    for (const bad of ['181', '-181']) {
      expect(
        createPhotoSchema.safeParse({ fileId, snagId: userId, gpsLongitude: bad }).success,
      ).toBe(false);
    }
    // Boundary values pass.
    expect(
      createPhotoSchema.parse({ fileId, visitId: userId, gpsLatitude: '90', gpsLongitude: '-180' }),
    ).toBeTruthy();
  });

  it('photo and video require exactly a defined attachment target (incl. null branches)', () => {
    expect(createPhotoSchema.safeParse({ fileId }).success).toBe(false);
    expect(createPhotoSchema.parse({ fileId, visitId: userId })).toBeTruthy();
    expect(createPhotoSchema.parse({ fileId, observationId: userId })).toBeTruthy();
    expect(createPhotoSchema.parse({ fileId, snagId: userId })).toBeTruthy();
    expect(createPhotoSchema.parse({ fileId, qualityCheckId: userId })).toBeTruthy();
    // Explicit nulls do not count as attachments.
    expect(createPhotoSchema.safeParse({ fileId, visitId: null, snagId: null }).success).toBe(
      false,
    );
    expect(createPhotoSchema.parse({ fileId, visitId: null, snagId: userId })).toBeTruthy();

    expect(createVideoSchema.safeParse({ fileId }).success).toBe(false);
    expect(createVideoSchema.parse({ fileId, visitId: userId, durationSeconds: 0 })).toBeTruthy();
    expect(createVideoSchema.parse({ fileId, qualityCheckId: userId })).toBeTruthy();
  });

  it('daily report calendar validation rejects impossible dates and accepts leap day', () => {
    expect(createDailyReportSchema.parse({ reportDate: '2024-02-29' })).toMatchObject({
      workforceCount: 0,
    });
    expect(createDailyReportSchema.safeParse({ reportDate: '2026-02-29' }).success).toBe(false);
    expect(createDailyReportSchema.safeParse({ reportDate: '2026-02-30' }).success).toBe(false);
    expect(createDailyReportSchema.safeParse({ reportDate: '2026-13-01' }).success).toBe(false);
    expect(createDailyReportSchema.safeParse({ reportDate: '2026/01/01' }).success).toBe(false);
    expect(updateDailyReportSchema.safeParse({}).success).toBe(false);
    expect(updateDailyReportSchema.parse({ weather: 'Ensoleillé' })).toEqual({
      weather: 'Ensoleillé',
    });
    expect(
      listDailyReportsQuerySchema.parse({ from: '2026-01-01', to: '2026-01-31' }),
    ).toMatchObject({
      from: '2026-01-01',
    });
  });

  it('observation, snag, quality and lab-test updates reject empty payloads', () => {
    expect(attendeeSchema.parse({ name: 'Ingénieur' })).toEqual({ name: 'Ingénieur' });
    expect(checklistItemSchema.parse({ label: 'Ferraillage', result: 'pass' })).toMatchObject({
      result: 'pass',
    });
    expect(createObservationSchema.parse({ reference: 'OBS-001', title: 'Fissure' })).toMatchObject(
      {
        severity: 'medium',
      },
    );
    for (const schema of [updateObservationSchema, updateSnagSchema, updateQualityCheckSchema]) {
      expect(schema.safeParse({}).success).toBe(false);
    }
    expect(updateObservationSchema.parse({ title: 'Obs' })).toEqual({ title: 'Obs' });
    expect(updateSnagSchema.parse({ title: 'SNG' })).toEqual({ title: 'SNG' });
    expect(updateQualityCheckSchema.parse({ title: 'QC' })).toEqual({ title: 'QC' });
    expect(transitionSnagSchema.parse({ status: 'raised' })).toEqual({ status: 'raised' });
  });

  it('lab measurements normalize numeric values and test-date ordering covers all branches', () => {
    expect(labTestMeasurementSchema.parse({ label: 'Résistance', value: 42 })).toEqual({
      label: 'Résistance',
      value: '42',
    });
    expect(labTestMeasurementSchema.parse({ label: 'Slump', value: ' 80 mm ' }).value).toBe(
      '80 mm',
    );

    const base = { reference: 'LAB-001', title: 'Essai béton' };
    // Neither date
    expect(createLabTestSchema.parse(base)).toMatchObject({ testType: 'concrete' });
    // Only sampledAt
    expect(createLabTestSchema.parse({ ...base, sampledAt: d1 })).toBeTruthy();
    // Only testedAt
    expect(createLabTestSchema.parse({ ...base, testedAt: d2 })).toBeTruthy();
    // Both, in order
    expect(createLabTestSchema.parse({ ...base, sampledAt: d1, testedAt: d2 })).toBeTruthy();
    // Both, inverted
    expect(createLabTestSchema.safeParse({ ...base, sampledAt: d2, testedAt: d1 }).success).toBe(
      false,
    );

    expect(updateLabTestSchema.safeParse({}).success).toBe(false);
    expect(updateLabTestSchema.parse({ title: 'Essai' })).toEqual({ title: 'Essai' });
    expect(updateLabTestSchema.parse({ sampledAt: d1 })).toBeTruthy();
    expect(updateLabTestSchema.parse({ testedAt: d2 })).toBeTruthy();
    expect(updateLabTestSchema.parse({ sampledAt: d1, testedAt: d2 })).toBeTruthy();
    expect(updateLabTestSchema.safeParse({ sampledAt: d2, testedAt: d1 }).success).toBe(false);
  });
});
