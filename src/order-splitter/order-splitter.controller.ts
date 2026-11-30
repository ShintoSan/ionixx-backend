import { Controller, Get, Post, Body, Patch, Param, Delete, ParseUUIDPipe } from '@nestjs/common';
import { OrderSplitterService } from './order-splitter.service';
import { CreateOrderSplitterDto } from './dto/create-order-splitter.dto';
import { UpdateOrderSplitterDto } from './dto/update-order-splitter.dto';

@Controller('order-splitter')
export class OrderSplitterController {
  constructor(private readonly orderSplitterService: OrderSplitterService) {}

  @Post()
  create(@Body() createOrderSplitterDto: CreateOrderSplitterDto) {
    return this.orderSplitterService.create(createOrderSplitterDto);
  }

  @Get()
  findAll() {
    return this.orderSplitterService.findAll();
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.orderSplitterService.findOne(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updateOrderSplitterDto: UpdateOrderSplitterDto) {
    return this.orderSplitterService.update(+id, updateOrderSplitterDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.orderSplitterService.remove(+id);
  }
}
