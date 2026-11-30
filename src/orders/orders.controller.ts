import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Response } from 'express';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiSecurity,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { OrdersService } from './orders.service';
import { CreateOrderDTO } from './dto/create-order.dto';
import { OrderResponse, PortfolioResponse } from './dto/order-response.dto';
import { ErrorResponse } from '../common/dto/error-response.dto';
import { PartnerApiKeyGuard } from '../common/guards/partner-api-key.guard';
import { PartnerUserGuard } from '../common/guards/partner-user.guard';
import { CurrentUserId } from '../common/decorators/current-user-id.decorator';
import { PARTNER_API_KEY_SECURITY, USER_ID_SECURITY } from '../swagger';
import {
  PaginationQueryDto,
  TOTAL_COUNT_HEADER,
  totalCountHeader,
} from '../common/dto/pagination-query.dto';

@ApiTags('orders')
// One requirement with both schemes = both headers are needed (separate decorators would mean either).
@ApiSecurity({ [PARTNER_API_KEY_SECURITY]: [], [USER_ID_SECURITY]: [] })
@ApiUnauthorizedResponse({
  type: ErrorResponse,
  description: 'Missing or wrong x-api-key, or missing x-user-id',
})
@ApiForbiddenResponse({
  type: ErrorResponse,
  description:
    'Partner API disabled (PARTNER_API_KEY not set), or x-user-id is not a known user',
})
@Controller('orders')
// Order matters: key first, so callers without a valid key can't probe which users exist.
@UseGuards(PartnerApiKeyGuard, PartnerUserGuard)
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  @ApiOperation({
    summary: 'Place a BUY or SELL order',
    description:
      'Market open → checks wallet balance (BUY) or holdings (SELL) and executes now. ' +
      'Market closed → checks funds, stores the order as SCHEDULED and executes it at the next open (re-checking funds).',
  })
  @ApiCreatedResponse({ type: OrderResponse })
  @ApiBadRequestResponse({
    type: ErrorResponse,
    description:
      'Validation failed, too many quantity decimals, or insufficient balance/holdings',
  })
  create(@CurrentUserId() userId: string, @Body() body: CreateOrderDTO) {
    return this.ordersService.create(userId, body);
  }

  @Get()
  @ApiOperation({
    summary:
      "The caller's orders, newest first. Paged with offset/limit; total in X-Total-Count.",
  })
  @ApiOkResponse({ type: [OrderResponse], headers: totalCountHeader })
  @ApiBadRequestResponse({
    type: ErrorResponse,
    description: 'Invalid offset or limit',
  })
  async findAll(
    @CurrentUserId() userId: string,
    @Query() { offset, limit }: PaginationQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { items, total } = await this.ordersService.findAll(
      userId,
      offset,
      limit,
    );
    res.setHeader(TOTAL_COUNT_HEADER, total);
    return items;
  }

  @Get('portfolio')
  @ApiOperation({ summary: "The caller's wallet balance and holdings" })
  @ApiOkResponse({ type: PortfolioResponse })
  getPortfolio(@CurrentUserId() userId: string) {
    return this.ordersService.getPortfolio(userId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'One order by id' })
  @ApiOkResponse({ type: OrderResponse })
  @ApiBadRequestResponse({
    type: ErrorResponse,
    description: 'id is not a UUID',
  })
  @ApiNotFoundResponse({
    type: ErrorResponse,
    description: 'No such order, or it belongs to another user',
  })
  findOne(
    @CurrentUserId() userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.ordersService.findOne(userId, id);
  }
}
