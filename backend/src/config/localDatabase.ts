import fs from 'node:fs';
import path from 'node:path';
import { Pool, PoolClient } from 'pg';
import { env } from './env';

// Node 22.13+ ships SQLite in core. This keeps local development self-contained.
const { DatabaseSync } = require('node:sqlite') as {
  DatabaseSync: new (filename: string) => any;
};

export type Document = Record<string, any>;
export type CommandInput = Record<string, any>;

export class GetCommand { constructor(public readonly input: CommandInput) {} }
export class PutCommand { constructor(public readonly input: CommandInput) {} }
export class UpdateCommand { constructor(public readonly input: CommandInput) {} }
export class DeleteCommand { constructor(public readonly input: CommandInput) {} }
export class QueryCommand { constructor(public readonly input: CommandInput) {} }
export class ScanCommand { constructor(public readonly input: CommandInput = {}) {} }
export class BatchWriteCommand { constructor(public readonly input: CommandInput) {} }
export class TransactWriteCommand { constructor(public readonly input: CommandInput) {} }

const primaryKeys: Record<string, string[]> = {
  users: ['userId'], solar: ['listingId'], subscriptions: ['subscriptionId'],
  reviews: ['reviewId'],
  favorites: ['userId', 'listingId'], payments: ['paymentId'], payouts: ['payoutId'],
  notifications: ['userId', 'notificationId'], conversations: ['conversationId'],
  messages: ['conversationId', 'messageId'], disputes: ['disputeId'], reports: ['reportId'],
};

const indexSortFields: Record<string, string> = {
  'providerId-index': 'createdAt',
  'area-price-index': 'pricePerKwh',
  'city-index': 'createdAt',
  'status-index': 'createdAt',
  'customerId-index': 'createdAt',
  'listingId-index': 'startDate',
  'subscriptionId-index': 'createdAt',
  'participant1-index': 'lastMessageAt',
  'participant2-index': 'lastMessageAt',
  'email-index': 'userId',
  'role-index': 'userId',
  'bookingId-index': 'createdAt',
  'reportedBy-index': 'createdAt',
};

function tableEntity(tableName: string): string {
  return tableName.replace(/^.*?-/, '');
}

function keyFor(tableName: string, key: Document): string {
  const keys = primaryKeys[tableEntity(tableName)];
  if (!keys || keys.some((field) => key[field] === undefined)) {
    throw new Error(`Invalid primary key for local table ${tableName}`);
  }
  return JSON.stringify(keys.map((field) => key[field]));
}

function splitExpression(expression: string, operator: 'AND' | 'OR'): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < expression.length; i++) {
    if (expression[i] === '(') depth++;
    else if (expression[i] === ')') depth--;
    const match = expression.slice(i).match(/^\s+(AND|OR)\s+/i);
    if (depth === 0 && match?.[1].toUpperCase() === operator) {
      parts.push(expression.slice(start, i).trim());
      i += match[0].length - 1;
      start = i + 1;
    }
  }
  if (parts.length === 0) return [expression.trim()];
  parts.push(expression.slice(start).trim());
  return parts;
}

function resolveName(name: string, names: Record<string, string> = {}): string {
  return names[name] || name;
}

function valueFor(token: string, values: Document = {}): any {
  if (token in values) return values[token];
  const unquoted = token.replace(/^['"]|['"]$/g, '');
  if (unquoted === 'NULL') return null;
  if (unquoted === 'true') return true;
  if (unquoted === 'false') return false;
  const numeric = Number(unquoted);
  return unquoted !== '' && Number.isFinite(numeric) ? numeric : unquoted;
}

function evaluateAtom(item: Document, expression: string, names: Document = {}, values: Document = {}): boolean {
  let trimmed = expression.trim();
  if (trimmed.startsWith('(') && trimmed.endsWith(')')) {
    trimmed = trimmed.slice(1, -1).trim();
  }
  const exists = trimmed.match(/^attribute_(not_)?exists\(([^)]+)\)$/i);
  if (exists) {
    const present = item[resolveName(exists[2].trim(), names)] !== undefined;
    return exists[1] ? !present : present;
  }
  const begins = trimmed.match(/^begins_with\(([^,]+),\s*([^)]+)\)$/i);
  if (begins) {
    const left = item[resolveName(begins[1].trim(), names)];
    const right = valueFor(begins[2].trim(), values);
    return typeof left === 'string' && left.startsWith(String(right));
  }
  const comparison = trimmed.match(/^(.+?)\s*(<=|>=|<>|!=|=|<|>)\s*(.+)$/);
  if (!comparison) throw new Error(`Unsupported local database expression: ${expression}`);
  const left = item[resolveName(comparison[1].trim(), names)];
  const right = valueFor(comparison[3].trim(), values);
  switch (comparison[2]) {
    case '=': return left === right;
    case '<>': case '!=': return left !== right;
    case '<': return left < right;
    case '<=': return left <= right;
    case '>': return left > right;
    case '>=': return left >= right;
    default: return false;
  }
}

function matches(item: Document, expression?: string, names: Document = {}, values: Document = {}): boolean {
  if (!expression) return true;
  const ors = splitExpression(expression, 'OR');
  return ors.some((orPart) => splitExpression(orPart, 'AND').every((part) =>
    evaluateAtom(item, part, names, values)));
}

export class LocalDocumentClient {
  private readonly db: any;

  constructor(filename = env.localDatabasePath) {
    fs.mkdirSync(path.dirname(filename), { recursive: true });
    this.db = new DatabaseSync(filename);
    this.db.exec(`PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS documents (
        table_name TEXT NOT NULL,
        document_key TEXT NOT NULL,
        document_json TEXT NOT NULL,
        PRIMARY KEY (table_name, document_key)
      );`);
  }

  async isEmpty(): Promise<boolean> {
    const row = this.db.prepare('SELECT COUNT(*) AS count FROM documents').get();
    return Number(row.count) === 0;
  }

  private read(tableName: string, key: Document): Document | undefined {
    const row = this.db.prepare('SELECT document_json FROM documents WHERE table_name = ? AND document_key = ?')
      .get(tableName, keyFor(tableName, key));
    return row ? JSON.parse(row.document_json) : undefined;
  }

  private write(tableName: string, item: Document): void {
    this.db.prepare(`INSERT INTO documents (table_name, document_key, document_json) VALUES (?, ?, ?)
      ON CONFLICT(table_name, document_key) DO UPDATE SET document_json = excluded.document_json`)
      .run(tableName, keyFor(tableName, item), JSON.stringify(item));
  }

  private all(tableName: string): Document[] {
    return this.db.prepare('SELECT document_json FROM documents WHERE table_name = ?')
      .all(tableName).map((row: any) => JSON.parse(row.document_json));
  }

  private sendOne(command: any): any {
    const input = command.input as CommandInput;
    if (command instanceof GetCommand) return { Item: this.read(input.TableName, input.Key) };
    if (command instanceof PutCommand) {
      const existing = this.read(input.TableName, input.Item);
      if (input.ConditionExpression && !matches(existing || {}, input.ConditionExpression,
        input.ExpressionAttributeNames, input.ExpressionAttributeValues)) {
        const error: any = new Error('The conditional write was not satisfied');
        error.name = 'ConditionalCheckFailedException';
        throw error;
      }
      this.write(input.TableName, input.Item);
      return {};
    }
    if (command instanceof DeleteCommand) {
      const existing = this.read(input.TableName, input.Key);
      if (input.ConditionExpression && !matches(existing || {}, input.ConditionExpression,
        input.ExpressionAttributeNames, input.ExpressionAttributeValues)) {
        const error: any = new Error('The conditional delete was not satisfied');
        error.name = 'ConditionalCheckFailedException';
        throw error;
      }
      this.db.prepare('DELETE FROM documents WHERE table_name = ? AND document_key = ?')
        .run(input.TableName, keyFor(input.TableName, input.Key));
      return {};
    }
    if (command instanceof UpdateCommand) {
      const item = this.read(input.TableName, input.Key) || { ...input.Key };
      const set = input.UpdateExpression.match(/^\s*SET\s+(.+)$/i)?.[1];
      if (!set) throw new Error(`Unsupported local update expression: ${input.UpdateExpression}`);
      for (const assignment of set.split(',')) {
        const match = assignment.trim().match(/^(.+?)\s*=\s*(.+)$/);
        if (!match) throw new Error(`Unsupported local update assignment: ${assignment}`);
        item[resolveName(match[1].trim(), input.ExpressionAttributeNames)] = valueFor(
          match[2].trim(), input.ExpressionAttributeValues);
      }
      this.write(input.TableName, item);
      return { Attributes: input.ReturnValues === 'ALL_NEW' ? item : undefined };
    }
    if (command instanceof QueryCommand || command instanceof ScanCommand) {
      let items = this.all(input.TableName);
      const expression = command instanceof QueryCommand ? input.KeyConditionExpression : input.FilterExpression;
      items = items.filter((item) => matches(item, expression,
        input.ExpressionAttributeNames, input.ExpressionAttributeValues));
      if (command instanceof QueryCommand && input.FilterExpression) {
        items = items.filter((item) => matches(item, input.FilterExpression,
          input.ExpressionAttributeNames, input.ExpressionAttributeValues));
      }
      if (command instanceof QueryCommand) {
        const sortField = indexSortFields[input.IndexName] || primaryKeys[tableEntity(input.TableName)]?.[1];
        if (sortField) {
          items.sort((a, b) => {
            const left = a[sortField];
            const right = b[sortField];
            return left === right ? 0 : left < right ? -1 : 1;
          });
          if (input.ScanIndexForward === false) items.reverse();
        }
      }
      if (input.Limit !== undefined) items = items.slice(0, input.Limit);
      return { Items: items };
    }
    if (command instanceof BatchWriteCommand) {
      for (const [tableName, requests] of Object.entries(input.RequestItems || {})) {
        for (const request of requests as any[]) {
          if (request.PutRequest) this.write(tableName, request.PutRequest.Item);
          if (request.DeleteRequest) {
            this.db.prepare('DELETE FROM documents WHERE table_name = ? AND document_key = ?')
              .run(tableName, keyFor(tableName, request.DeleteRequest.Key));
          }
        }
      }
      return { UnprocessedItems: {} };
    }
    throw new Error(`Unsupported local database command: ${command?.constructor?.name || 'unknown'}`);
  }

  async send(command: any): Promise<any> {
    if (command instanceof TransactWriteCommand) {
      this.db.exec('BEGIN IMMEDIATE');
      try {
        for (const operation of command.input.TransactItems || []) {
          if (operation.Put) this.sendOne(new PutCommand(operation.Put));
          else if (operation.Delete) this.sendOne(new DeleteCommand(operation.Delete));
          else throw new Error('Unsupported local transaction operation');
        }
        this.db.exec('COMMIT');
        return {};
      } catch (error) {
        this.db.exec('ROLLBACK');
        if ((error as any)?.name === 'ConditionalCheckFailedException') {
          const cancelled: any = new Error('A local transaction condition was not satisfied');
          cancelled.name = 'TransactionCanceledException';
          throw cancelled;
        }
        throw error;
      }
    }
    return this.sendOne(command);
  }

  close(): void { this.db.close(); }

  async healthCheck(): Promise<void> {
    this.db.prepare('SELECT 1').get();
  }
}

/** PostgreSQL-backed document adapter used in hosted environments. */
export class PostgresDocumentClient {
  private readonly pool: Pool;
  private initialization?: Promise<void>;

  constructor(connectionString = env.databaseUrl) {
    if (!connectionString) throw new Error('DATABASE_URL is required for PostgreSQL storage');
    this.pool = new Pool({ connectionString, max: 10 });
  }

  private async initialize(): Promise<void> {
    if (!this.initialization) {
      this.initialization = this.pool.query(`
        CREATE TABLE IF NOT EXISTS solarshare_documents (
          table_name TEXT NOT NULL,
          document_key TEXT NOT NULL,
          document_json JSONB NOT NULL,
          PRIMARY KEY (table_name, document_key)
        );
        CREATE INDEX IF NOT EXISTS solarshare_documents_table_idx
          ON solarshare_documents (table_name);
      `).then(() => undefined).catch((error) => {
        this.initialization = undefined;
        throw error;
      });
    }
    await this.initialization;
  }

  private async read(executor: Pool | PoolClient, tableName: string, key: Document): Promise<Document | undefined> {
    const result = await executor.query(
      'SELECT document_json FROM solarshare_documents WHERE table_name = $1 AND document_key = $2',
      [tableName, keyFor(tableName, key)],
    );
    return result.rows[0]?.document_json;
  }

  private async write(executor: Pool | PoolClient, tableName: string, item: Document): Promise<void> {
    await executor.query(`
      INSERT INTO solarshare_documents (table_name, document_key, document_json)
      VALUES ($1, $2, $3::jsonb)
      ON CONFLICT (table_name, document_key)
      DO UPDATE SET document_json = EXCLUDED.document_json
    `, [tableName, keyFor(tableName, item), JSON.stringify(item)]);
  }

  private async remove(executor: Pool | PoolClient, tableName: string, key: Document): Promise<void> {
    await executor.query(
      'DELETE FROM solarshare_documents WHERE table_name = $1 AND document_key = $2',
      [tableName, keyFor(tableName, key)],
    );
  }

  private async all(executor: Pool | PoolClient, tableName: string): Promise<Document[]> {
    const result = await executor.query(
      'SELECT document_json FROM solarshare_documents WHERE table_name = $1', [tableName],
    );
    return result.rows.map((row) => row.document_json as Document);
  }

  private async sendOne(command: any, executor: Pool | PoolClient): Promise<any> {
    const input = command.input as CommandInput;
    if (command instanceof GetCommand) return { Item: await this.read(executor, input.TableName, input.Key) };
    if (command instanceof PutCommand) {
      const existing = await this.read(executor, input.TableName, input.Item);
      if (input.ConditionExpression && !matches(existing || {}, input.ConditionExpression,
        input.ExpressionAttributeNames, input.ExpressionAttributeValues)) {
        const error: any = new Error('The conditional write was not satisfied');
        error.name = 'ConditionalCheckFailedException';
        throw error;
      }
      await this.write(executor, input.TableName, input.Item);
      return {};
    }
    if (command instanceof DeleteCommand) {
      const existing = await this.read(executor, input.TableName, input.Key);
      if (input.ConditionExpression && !matches(existing || {}, input.ConditionExpression,
        input.ExpressionAttributeNames, input.ExpressionAttributeValues)) {
        const error: any = new Error('The conditional delete was not satisfied');
        error.name = 'ConditionalCheckFailedException';
        throw error;
      }
      await this.remove(executor, input.TableName, input.Key);
      return {};
    }
    if (command instanceof UpdateCommand) {
      const item = (await this.read(executor, input.TableName, input.Key)) || { ...input.Key };
      const set = input.UpdateExpression.match(/^\s*SET\s+(.+)$/i)?.[1];
      if (!set) throw new Error(`Unsupported local update expression: ${input.UpdateExpression}`);
      for (const assignment of set.split(',')) {
        const match = assignment.trim().match(/^(.+?)\s*=\s*(.+)$/);
        if (!match) throw new Error(`Unsupported local update assignment: ${assignment}`);
        item[resolveName(match[1].trim(), input.ExpressionAttributeNames)] = valueFor(
          match[2].trim(), input.ExpressionAttributeValues);
      }
      await this.write(executor, input.TableName, item);
      return { Attributes: input.ReturnValues === 'ALL_NEW' ? item : undefined };
    }
    if (command instanceof QueryCommand || command instanceof ScanCommand) {
      let items = await this.all(executor, input.TableName);
      const expression = command instanceof QueryCommand ? input.KeyConditionExpression : input.FilterExpression;
      items = items.filter((item) => matches(item, expression,
        input.ExpressionAttributeNames, input.ExpressionAttributeValues));
      if (command instanceof QueryCommand && input.FilterExpression) {
        items = items.filter((item) => matches(item, input.FilterExpression,
          input.ExpressionAttributeNames, input.ExpressionAttributeValues));
      }
      if (command instanceof QueryCommand) {
        const sortField = indexSortFields[input.IndexName] || primaryKeys[tableEntity(input.TableName)]?.[1];
        if (sortField) {
          items.sort((a, b) => {
            const left = a[sortField];
            const right = b[sortField];
            return left === right ? 0 : left < right ? -1 : 1;
          });
          if (input.ScanIndexForward === false) items.reverse();
        }
      }
      if (input.Limit !== undefined) items = items.slice(0, input.Limit);
      return { Items: items };
    }
    if (command instanceof BatchWriteCommand) {
      for (const [tableName, requests] of Object.entries(input.RequestItems || {})) {
        for (const request of requests as any[]) {
          if (request.PutRequest) await this.write(executor, tableName, request.PutRequest.Item);
          if (request.DeleteRequest) await this.remove(executor, tableName, request.DeleteRequest.Key);
        }
      }
      return { UnprocessedItems: {} };
    }
    throw new Error(`Unsupported database command: ${command?.constructor?.name || 'unknown'}`);
  }

  async send(command: any): Promise<any> {
    await this.initialize();
    if (command instanceof TransactWriteCommand) {
      const client = await this.pool.connect();
      try {
        await client.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
        for (const operation of command.input.TransactItems || []) {
          if (operation.Put) await this.sendOne(new PutCommand(operation.Put), client);
          else if (operation.Delete) await this.sendOne(new DeleteCommand(operation.Delete), client);
          else throw new Error('Unsupported transaction operation');
        }
        await client.query('COMMIT');
        return {};
      } catch (error) {
        await client.query('ROLLBACK');
        if ((error as any)?.name === 'ConditionalCheckFailedException') {
          const cancelled: any = new Error('A transaction condition was not satisfied');
          cancelled.name = 'TransactionCanceledException';
          throw cancelled;
        }
        throw error;
      } finally {
        client.release();
      }
    }
    return this.sendOne(command, this.pool);
  }

  async healthCheck(): Promise<void> {
    await this.initialize();
    await this.pool.query('SELECT 1');
  }

  async close(): Promise<void> { await this.pool.end(); }
}

export const docClient = env.databaseUrl
  ? new PostgresDocumentClient(env.databaseUrl)
  : new LocalDocumentClient();
