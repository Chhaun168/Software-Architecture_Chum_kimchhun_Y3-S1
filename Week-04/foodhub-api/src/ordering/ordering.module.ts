import { Module } from '@nestjs/common';
import { EventsPublisher } from './events.publisher.js';
import { PostgresOrderRepository } from './postgres-order.repository.js';

@Module({
  providers: [EventsPublisher, PostgresOrderRepository],
  exports: [EventsPublisher, PostgresOrderRepository],
})
export class OrderingModule {}