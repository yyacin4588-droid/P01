import { sql } from 'drizzle-orm';
import { timestamp, uuid } from 'drizzle-orm/pg-core';

export function primaryId() {
  return uuid('id')
    .primaryKey()
    .default(sql`app.uuid_v7()`);
}

export function createdAt() {
  return timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow();
}

export function updatedAt() {
  return timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow();
}

export function deletedAt() {
  return timestamp('deleted_at', { withTimezone: true, mode: 'date' });
}

export function auditColumns() {
  return {
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  };
}

export function auditActorColumns() {
  return {
    createdBy: uuid('created_by'),
    updatedBy: uuid('updated_by'),
  };
}
