import { ArrayNotEmpty, IsArray, IsDefined, IsEnum, IsNotEmpty, IsString, ValidateNested } from "class-validator";
import { OrderListDTO } from "./order-list.dto";
import { Type } from "class-transformer";
import { ApiProperty } from "@nestjs/swagger";
import { ToUpperCase } from "../../common/transformers/to-upper-case";

export enum orderType {
    BUY = "BUY",
    SELL = "SELL",
}

export class CreateOrderDTO {
    @ApiProperty({ example: 'demo-user', description: 'User whose wallet and holdings are used' })
    @IsString()
    @IsNotEmpty()
    userId: string;

    @ApiProperty({ enum: orderType, example: orderType.BUY, description: 'Case-insensitive; stored uppercase' })
    @ToUpperCase()
    @IsEnum(orderType, { message: '$property must be one of: BUY, SELL' })
    @IsDefined({message: '$property is required.'})
    type: orderType;

    @ApiProperty({ type: () => [OrderListDTO], minItems: 1 })
    @ValidateNested({ each: true })
    @ArrayNotEmpty()
    @IsArray()
    @Type(() => OrderListDTO)
    orderList: OrderListDTO[];
}
