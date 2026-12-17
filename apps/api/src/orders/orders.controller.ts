import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import {
  type OrderListQuery,
  OrderListQuerySchema,
  type OrderListResponse,
  type OutcomeResult,
  type RecordOutcome,
  RecordOutcomeSchema,
  type ReviewOrder,
  ReviewOrderSchema,
} from "@ordershield/shared";
import { CurrentPrincipal, Roles } from "../auth/decorators";
import type { UserPrincipal } from "../auth/principal";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { OrdersService } from "./orders.service";
import { OutcomesService } from "./outcomes.service";

@Controller("orders")
export class OrdersController {
  constructor(
    @Inject(OrdersService) private readonly orders: OrdersService,
    @Inject(OutcomesService) private readonly outcomes: OutcomesService,
  ) {}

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

  /** Approve or cancel an order that is on hold or awaiting the customer. */
  @Post(":id/review")
  @HttpCode(200)
  @Roles("OWNER", "ADMIN")
  review(
    @Param("id", new ParseUUIDPipe()) id: string,
    @CurrentPrincipal() principal: UserPrincipal,
    @Body(new ZodValidationPipe(ReviewOrderSchema)) body: ReviewOrder,
  ) {
    return this.orders.review(id, principal, body);
  }

  /** Record (or correct) the delivery outcome of a shipped order. */
  @Put(":id/outcome")
  @Roles("OWNER", "ADMIN")
  outcome(
    @Param("id", new ParseUUIDPipe()) id: string,
    @CurrentPrincipal() principal: UserPrincipal,
    @Body(new ZodValidationPipe(RecordOutcomeSchema)) body: RecordOutcome,
  ): Promise<OutcomeResult> {
    return this.outcomes.record(
      { id },
      body,
      { type: "USER", id: principal.userId },
      principal.brandId,
    );
  }
}
