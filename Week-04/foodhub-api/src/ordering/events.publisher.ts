import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import amqp from 'amqplib';
import type { Channel, ChannelModel } from 'amqplib';
import { randomUUID } from 'node:crypto';

@Injectable()
export class EventsPublisher implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EventsPublisher.name);
  private conn: ChannelModel;
  private channel: Channel;

  async onModuleInit() {
    const url = process.env.RABBIT_URL ?? 'amqp://localhost';
    const maxRetries = 15;
    const retryDelayMs = 2000;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        this.conn = await amqp.connect(url);
        this.channel = await this.conn.createChannel();
        await this.channel.assertExchange('orders', 'fanout', { durable: true });
        this.logger.log(`Connected to RabbitMQ at ${url}`);
        return;
      } catch (err) {
        this.logger.warn(
          `RabbitMQ connection attempt ${attempt}/${maxRetries} failed (${(err as Error).message}). Retrying in ${retryDelayMs}ms...`,
        );
        if (attempt === maxRetries) {
          throw err;
        }
        await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
      }
    }
  }

  publish(type: string, data: object) {
    const event = { eventId: randomUUID(), type, occurredAt: new Date().toISOString(), ...data };
    this.channel.publish('orders', '', Buffer.from(JSON.stringify(event)), {
      persistent: true,
      contentType: 'application/json',
    });
    return event;
  }

  async onModuleDestroy() {
    await this.channel?.close();
    await this.conn?.close();
  }
}