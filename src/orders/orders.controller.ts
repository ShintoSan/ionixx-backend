import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { OrdersService } from './orders.service';
import { CreateOrderDTO } from './dto/create-order.dto';

@Controller('orders')
export class OrdersController {
    constructor(private readonly ordersService: OrdersService) {}

    @Post()
    create(@Body() body: CreateOrderDTO) {
        return this.ordersService.create(body);
    }

    @Get()
    findAll() {
        return this.ordersService.findAll();
    }

    @Get('users/:userId/portfolio')
    getPortfolio(@Param('userId') userId: string) {
        return this.ordersService.getPortfolio(userId);
    }

    @Get(':id')
    findOne(@Param('id', ParseUUIDPipe) id: string) {
        return this.ordersService.findOne(id);
    }
}
