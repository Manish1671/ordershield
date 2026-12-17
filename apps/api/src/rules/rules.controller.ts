import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from "@nestjs/common";
import {
  type ParsedRuleInput,
  RuleActionSchema,
  RuleConditionSchema,
  type RuleDto,
  RuleInputSchema,
  RuleUpdateSchema,
} from "@ordershield/shared";
import { z } from "zod";
import { Roles } from "../auth/decorators";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { RulesService } from "./rules.service";

const RuleTestSchema = z.object({
  orderId: z.uuid(),
  /** Optional draft rule to test instead of the saved rule set. */
  draft: z
    .object({ conditions: RuleConditionSchema, actions: z.array(RuleActionSchema).min(1) })
    .optional(),
});

@Controller("rules")
export class RulesController {
  constructor(@Inject(RulesService) private readonly rules: RulesService) {}

  @Get()
  list(): Promise<RuleDto[]> {
    return this.rules.list();
  }

  @Get(":id")
  get(@Param("id", new ParseUUIDPipe()) id: string): Promise<RuleDto> {
    return this.rules.get(id);
  }

  @Post()
  @Roles("OWNER", "ADMIN")
  create(@Body(new ZodValidationPipe(RuleInputSchema)) body: ParsedRuleInput): Promise<RuleDto> {
    return this.rules.create(body);
  }

  @Patch(":id")
  @Roles("OWNER", "ADMIN")
  update(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(RuleUpdateSchema)) body: Partial<ParsedRuleInput>,
  ): Promise<RuleDto> {
    return this.rules.update(id, body);
  }

  @Delete(":id")
  @HttpCode(204)
  @Roles("OWNER", "ADMIN")
  async remove(@Param("id", new ParseUUIDPipe()) id: string): Promise<void> {
    await this.rules.remove(id);
  }

  @Post("test")
  @HttpCode(200)
  test(@Body(new ZodValidationPipe(RuleTestSchema)) body: z.infer<typeof RuleTestSchema>) {
    return this.rules.test(body.orderId, body.draft);
  }
}
