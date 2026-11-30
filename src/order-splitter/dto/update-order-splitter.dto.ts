import { PartialType } from '@nestjs/swagger';
import { CreateOrderSplitterDto } from './create-order-splitter.dto';

export class UpdateOrderSplitterDto extends PartialType(CreateOrderSplitterDto) {}
