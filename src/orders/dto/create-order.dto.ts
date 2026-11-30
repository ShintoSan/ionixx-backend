import { ArrayNotEmpty, IsArray, IsDefined, IsEnum, IsNotEmpty, IsString, ValidateNested } from "class-validator";
import { OrderListDTO } from "./order-list.dto";
import { Type } from "class-transformer";

export enum orderType {
    BUY = "BUY",
    SELL = "SELL",
}

export class CreateOrderDTO {
    @IsString()
    @IsNotEmpty()
    userId: string;

    @IsEnum(orderType, { message: '$property must be one of: BUY, SELL' })
    @IsDefined({message: '$property is required.'})
    type: orderType;

    @ValidateNested({ each: true })
    @ArrayNotEmpty()
    @IsArray()
    @Type(() => OrderListDTO)
    orderList: OrderListDTO[];
}
