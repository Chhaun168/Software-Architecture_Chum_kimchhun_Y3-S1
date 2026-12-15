import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Pool } from 'pg';
import type { Order } from '../data.js';

@Injectable()
export class PostgresOrderRepository implements OnModuleInit, OnModuleDestroy {
  private readonly pool: Pool;

  constructor() {
    const connectionString =
      process.env.DATABASE_URL ?? 'postgresql://postgres:foodhub@localhost:5432/postgres';
    this.pool = new Pool({ connectionString });
  }

  async onModuleInit(): Promise<void> {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS service_orders (
        id TEXT PRIMARY KEY,
        restaurant_id INTEGER NOT NULL,
        items JSONB NOT NULL,
        status TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
  }

  async create(order: Order): Promise<Order> {
    const result = await this.pool.query<{
      id: string;
      restaurant_id: number;
      items: string[];
      status: string;
    }>(
      `
      INSERT INTO service_orders (id, restaurant_id, items, status)
      VALUES ($1, $2, $3::jsonb, $4)
      RETURNING id, restaurant_id, items, status
      `,
      [order.id, order.restaurantId, JSON.stringify(order.items), order.status],
    );

    const row = result.rows[0];
    return {
      id: row.id,
      restaurantId: row.restaurant_id,
      items: row.items,
      status: row.status,
    };
  }

  async findById(id: string): Promise<Order | null> {
    const result = await this.pool.query<{
      id: string;
      restaurant_id: number;
      items: string[];
      status: string;
    }>(
      `
      SELECT id, restaurant_id, items, status
      FROM service_orders
      WHERE id = $1
      `,
      [id],
    );

    const row = result.rows[0];
    if (!row) return null;

    return {
      id: row.id,
      restaurantId: row.restaurant_id,
      items: row.items,
      status: row.status,
    };
  }

  async updateStatus(id: string, status: string): Promise<Order | null> {
    const result = await this.pool.query<{
      id: string;
      restaurant_id: number;
      items: string[];
      status: string;
    }>(
      `
      UPDATE service_orders
      SET status = $2
      WHERE id = $1
      RETURNING id, restaurant_id, items, status
      `,
      [id, status],
    );

    const row = result.rows[0];
    if (!row) return null;

    return {
      id: row.id,
      restaurantId: row.restaurant_id,
      items: row.items,
      status: row.status,
    };
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}