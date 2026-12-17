import { Module } from "@nestjs/common";
import { OrderIngestionService } from "./order-ingestion.service";
import { MessagesController } from "./messages.controller";
import { OrdersController } from "./orders.controller";
import { OrdersService } from "./orders.service";
import { OutcomesService } from "./outcomes.service";

@Module({
  controllers: [OrdersController, MessagesController],
  providers: [OrdersService, OrderIngestionService, OutcomesService],
  exports: [OrdersService, OrderIngestionService, OutcomesService],
})
export class OrdersModule {}
