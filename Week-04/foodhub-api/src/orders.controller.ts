import { Body, Controller, Get, Headers, HttpCode, NotFoundException, ConflictException, Param, Patch, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { ArrayNotEmpty, IsIn, IsInt, IsString } from 'class-validator';
import { randomUUID } from 'node:crypto';
import { IDEMPOTENCY, RESTAURANTS, type Order } from './data.js';
import { EventsPublisher } from './ordering/events.publisher.js';
import { PostgresOrderRepository } from './ordering/postgres-order.repository.js';

export class CreateOrderDto {
  @IsInt() restaurantId: number;
  @ArrayNotEmpty() @IsString({ each: true }) items: string[];
}

export class UpdateOrderStatusDto {
  @IsIn(['COOKING', 'DELIVERING', 'DELIVERED', 'CANCELLED'])
  status: string;
}

@Controller('v1/orders')
export class OrdersController {
  constructor(
    private readonly events: EventsPublisher,
    private readonly ordersRepo: PostgresOrderRepository,
  ) {}

  @Post()
  @HttpCode(201)
  async create(
    @Body() dto: CreateOrderDto,
    @Headers('idempotency-key') key: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (key && IDEMPOTENCY.has(key)) {
      const existingId = IDEMPOTENCY.get(key)!;
      const existingOrder = await this.ordersRepo.findById(existingId);
      if (existingOrder) {
        res.status(200);
        return existingOrder;
      }
    }
    if (!RESTAURANTS.some((r) => r.id === dto.restaurantId)) {
      throw new NotFoundException('restaurant not found');
    }
    const order: Order = { id: randomUUID(), status: 'PLACED', ...dto };
    const saved = await this.ordersRepo.create(order);
    if (key) IDEMPOTENCY.set(key, saved.id);
    this.events.publish('OrderPlaced', { orderId: saved.id, restaurantId: dto.restaurantId, items: dto.items });
    return saved;
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    const order = await this.ordersRepo.findById(id);
    if (!order) throw new NotFoundException('order not found');
    return order;
  }

  @Patch(':id')
  async updateStatus(@Param('id') id: string, @Body() dto: UpdateOrderStatusDto) {
    const order = await this.ordersRepo.findById(id);
    if (!order) throw new NotFoundException('order not found');

    const current = order.status;
    const next = dto.status;

    const validTransitions: Record<string, string[]> = {
      PLACED: ['COOKING', 'CANCELLED'],
      COOKING: ['DELIVERING'],
      DELIVERING: ['DELIVERED'],
      DELIVERED: [],
      CANCELLED: [],
    };

    if (!validTransitions[current]?.includes(next)) {
      throw new ConflictException(`invalid status transition from ${current} to ${next}`);
    }

    const updated = await this.ordersRepo.updateStatus(id, next);
    if (!updated) throw new NotFoundException('order not found');
    return updated;
  }
}