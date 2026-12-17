import { Controller, Get, Inject, Param, ParseUUIDPipe, Query } from "@nestjs/common";
import {
  type OrderListQuery,
  OrderListQuerySchema,
  type OrderListResponse,
} from "@ordershield/shared";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { OrdersService } from "./orders.service";

@Controller("orders")
export class OrdersController {
  constructor(@Inject(OrdersService) private readonly orders: OrdersService) {}

  @Get()
  list(
    @Query(new ZodValidationPipe(OrderListQuerySchema)) query: OrderListQuery,
  ): Promise<OrderListResponse> {
    return this.orders.list(query);
  }

  @Get(":id")
  detail(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.orders.detail(id);
  }
}
