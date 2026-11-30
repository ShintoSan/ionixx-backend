import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Res } from '@nestjs/common';
import { Response } from 'express';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { OrdersService } from './orders.service';
import { CreateOrderDTO } from './dto/create-order.dto';
import { OrderResponse, PortfolioResponse } from './dto/order-response.dto';
import { ErrorResponse } from '../common/dto/error-response.dto';
import { PaginationQueryDto, TOTAL_COUNT_HEADER, totalCountHeader } from '../common/dto/pagination-query.dto';

@ApiTags('orders')
@Controller('orders')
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
        description: 'Validation failed, too many quantity decimals, or insufficient balance/holdings',
    })
    create(@Body() body: CreateOrderDTO) {
        return this.ordersService.create(body);
    }

    @Get()
    @ApiOperation({ summary: 'Historic orders, newest first. Paged with offset/limit; total in X-Total-Count.' })
    @ApiOkResponse({ type: [OrderResponse], headers: totalCountHeader })
    @ApiBadRequestResponse({ type: ErrorResponse, description: 'Invalid offset or limit' })
    async findAll(@Query() { offset, limit }: PaginationQueryDto, @Res({ passthrough: true }) res: Response) {
        const { items, total } = await this.ordersService.findAll(offset, limit);
        res.setHeader(TOTAL_COUNT_HEADER, total);
        return items;
    }

    @Get('users/:userId/portfolio')
    @ApiOperation({ summary: "A user's wallet balance and holdings" })
    @ApiOkResponse({ type: PortfolioResponse })
    getPortfolio(@Param('userId') userId: string) {
        return this.ordersService.getPortfolio(userId);
    }

    @Get(':id')
    @ApiOperation({ summary: 'One order by id' })
    @ApiOkResponse({ type: OrderResponse })
    @ApiBadRequestResponse({ type: ErrorResponse, description: 'id is not a UUID' })
    @ApiNotFoundResponse({ type: ErrorResponse })
    findOne(@Param('id', ParseUUIDPipe) id: string) {
        return this.ordersService.findOne(id);
    }
}
