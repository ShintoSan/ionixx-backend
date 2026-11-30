import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  ParseUUIDPipe,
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
import { OrderSplitterService } from './order-splitter.service';
import { CreateOrderSplitterDto } from './dto/create-order-splitter.dto';
import { OrderSplitResponse } from './dto/order-split-response.dto';
import { ErrorResponse } from '../common/dto/error-response.dto';
import { PartnerApiKeyGuard } from '../common/guards/partner-api-key.guard';
import { PARTNER_API_KEY_SECURITY } from '../swagger';
import {
  PaginationQueryDto,
  TOTAL_COUNT_HEADER,
  totalCountHeader,
} from '../common/dto/pagination-query.dto';

@ApiTags('order-splitter')
@ApiSecurity(PARTNER_API_KEY_SECURITY)
@ApiUnauthorizedResponse({
  type: ErrorResponse,
  description: 'Missing or wrong x-api-key',
})
@ApiForbiddenResponse({
  type: ErrorResponse,
  description: 'Partner API disabled (PARTNER_API_KEY not set)',
})
@Controller('order-splitter')
@UseGuards(PartnerApiKeyGuard)
export class OrderSplitterController {
  constructor(private readonly orderSplitterService: OrderSplitterService) {}

  @Post()
  @ApiOperation({
    summary: 'Split an amount across a model portfolio',
    description:
      'Returns the amount and number of shares per stock, and when to execute (markets open Mon–Fri). The result is stored as history. ' +
      'This is a calculation only: it places no orders and does not check any wallet balance (BUY) or holdings (SELL) — ' +
      'those checks happen when the orders are placed with POST /orders.',
  })
  @ApiCreatedResponse({ type: OrderSplitResponse })
  @ApiBadRequestResponse({
    type: ErrorResponse,
    description:
      'Validation failed (e.g. percentages do not total 100), or a line is too small to buy any shares',
  })
  create(@Body() createOrderSplitterDto: CreateOrderSplitterDto) {
    return this.orderSplitterService.create(createOrderSplitterDto);
  }

  @Get()
  @ApiOperation({
    summary:
      'Historic order splits, newest first. Paged with offset/limit; total in X-Total-Count.',
  })
  @ApiOkResponse({ type: [OrderSplitResponse], headers: totalCountHeader })
  @ApiBadRequestResponse({
    type: ErrorResponse,
    description: 'Invalid offset or limit',
  })
  async findAll(
    @Query() { offset, limit }: PaginationQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { items, total } = await this.orderSplitterService.findAll(
      offset,
      limit,
    );
    res.setHeader(TOTAL_COUNT_HEADER, total);
    return items;
  }

  @Get(':id')
  @ApiOperation({ summary: 'One order split by id' })
  @ApiOkResponse({ type: OrderSplitResponse })
  @ApiBadRequestResponse({
    type: ErrorResponse,
    description: 'id is not a UUID',
  })
  @ApiNotFoundResponse({ type: ErrorResponse })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.orderSplitterService.findOne(id);
  }
}
