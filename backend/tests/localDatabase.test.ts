import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  LocalDocumentClient, GetCommand, PutCommand, QueryCommand, ScanCommand,
  UpdateCommand, TransactWriteCommand,
} from '../src/config/localDatabase';

describe('Local SQLite document store', () => {
  let directory: string;
  let client: LocalDocumentClient;

  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'solarshare-sqlite-'));
    client = new LocalDocumentClient(path.join(directory, 'test.sqlite'));
  });

  afterEach(() => {
    client.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  it('persists, queries, filters, and updates solar documents', async () => {
    await client.send(new PutCommand({
      TableName: 'solarshare-solar',
      Item: { listingId: 'solar-1', area: 'Whitefield', pricePerKwh: 6.5, status: 'ACTIVE' },
    }));
    const result = await client.send(new QueryCommand({
      TableName: 'solarshare-solar',
      KeyConditionExpression: 'area = :area AND pricePerKwh <= :price',
      ExpressionAttributeValues: { ':area': 'Whitefield', ':price': 10 },
    }));
    expect(result.Items).toHaveLength(1);

    const active = await client.send(new ScanCommand({
      TableName: 'solarshare-solar',
      FilterExpression: '#status = :active',
      ExpressionAttributeNames: { '#status': 'status' },
      ExpressionAttributeValues: { ':active': 'ACTIVE' },
    }));
    expect(active.Items[0].listingId).toBe('solar-1');

    await client.send(new UpdateCommand({
      TableName: 'solarshare-solar',
      Key: { listingId: 'solar-1' },
      UpdateExpression: 'SET #status = :status',
      ExpressionAttributeNames: { '#status': 'status' },
      ExpressionAttributeValues: { ':status': 'INACTIVE' },
      ReturnValues: 'ALL_NEW',
    }));
    const updated = await client.send(new GetCommand({
      TableName: 'solarshare-solar', Key: { listingId: 'solar-1' },
    }));
    expect(updated.Item.status).toBe('INACTIVE');
  });

  it('rolls back all writes when a subscription transaction conflicts', async () => {
    const table = 'solarshare-subscriptions';
    await client.send(new PutCommand({
      TableName: table,
      Item: { subscriptionId: 'sub-1', currentPeriod: '2026-11', status: 'PAID' },
    }));
    await expect(client.send(new TransactWriteCommand({
      TransactItems: [
        { Put: {
          TableName: table,
          Item: { subscriptionId: 'sub-1', currentPeriod: '2026-12', status: 'PENDING' },
          ConditionExpression: 'attribute_not_exists(currentPeriod) OR #status = :released',
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: { ':released': 'CANCELLED' },
        } },
        { Put: {
          TableName: table,
          Item: { subscriptionId: 'sub-1', currentPeriod: '2026-11', status: 'PAID' },
          ConditionExpression: 'attribute_not_exists(currentPeriod) OR #status = :released',
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: { ':released': 'CANCELLED' },
        } },
      ],
    }))).rejects.toMatchObject({ name: 'TransactionCanceledException' });

    const rolledBack = await client.send(new GetCommand({
      TableName: table, Key: { subscriptionId: 'sub-1' },
    }));
    expect(rolledBack.Item.currentPeriod).toBe('2026-11');
  });

  it('supports begins_with queries on composite keys', async () => {
    await client.send(new PutCommand({
      TableName: 'solarshare-messages',
      Item: { conversationId: 'conv-1', messageId: '2026-11-17T10#msg1', content: 'hello' },
    }));
    const result = await client.send(new QueryCommand({
      TableName: 'solarshare-messages',
      KeyConditionExpression: 'conversationId = :conv AND begins_with(messageId, :prefix)',
      ExpressionAttributeValues: { ':conv': 'conv-1', ':prefix': '2026-11-17T10#' },
    }));
    expect(result.Items).toHaveLength(1);
  });
});
