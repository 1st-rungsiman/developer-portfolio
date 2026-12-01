import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import type { Role } from './session'

export const workspaces = sqliteTable('v4_workspaces', {
  id: text().primaryKey(),
  tokenHash: text('token_hash').notNull().unique(),
  csrf: text().notNull(),
  role: text().$type<Role>().notNull().default('admin'),
  expiresAt: integer('expires_at').notNull(),
})
