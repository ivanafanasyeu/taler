import type { Client } from '@libsql/client'
import { drizzle } from 'drizzle-orm/libsql/web'

export const openDatabase = (client: Client) => drizzle({ client, casing: 'snake_case' })
export type Database = ReturnType<typeof openDatabase>
