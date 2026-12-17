import { Body, Controller, Get, Inject, Param, ParseUUIDPipe, Patch, Post } from "@nestjs/common";
import {
  type CreateStoreRequest,
  CreateStoreRequestSchema,
  type StoreSummary,
  type StoreWithSecret,
  type UpdateStoreRequest,
  UpdateStoreRequestSchema,
} from "@ordershield/shared";
import { Roles } from "../auth/decorators";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { StoresService } from "./stores.service";

@Controller("stores")
export class StoresController {
  constructor(@Inject(StoresService) private readonly stores: StoresService) {}

  @Get()
  list(): Promise<StoreSummary[]> {
    return this.stores.list();
  }

  @Get(":id")
  get(@Param("id", new ParseUUIDPipe()) id: string): Promise<StoreSummary> {
    return this.stores.get(id);
  }

  @Post()
  @Roles("OWNER", "ADMIN")
  create(
    @Body(new ZodValidationPipe(CreateStoreRequestSchema)) body: CreateStoreRequest,
  ): Promise<StoreWithSecret> {
    return this.stores.create(body);
  }

  @Patch(":id")
  @Roles("OWNER", "ADMIN")
  update(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(UpdateStoreRequestSchema)) body: UpdateStoreRequest,
  ): Promise<StoreSummary> {
    return this.stores.update(id, body);
  }

  @Post(":id/rotate-secret")
  @Roles("OWNER", "ADMIN")
  rotateSecret(@Param("id", new ParseUUIDPipe()) id: string): Promise<StoreWithSecret> {
    return this.stores.rotateSecret(id);
  }
}
