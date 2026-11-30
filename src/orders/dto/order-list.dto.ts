import { Type } from "class-transformer";
import { IsDefined, IsNotEmpty, IsNumber, IsOptional, IsPositive, IsString, Min } from "class-validator";
import { QUANTITY_DECIMAL_PLACES } from "../../common/constant";

export class OrderListDTO {

    @IsOptional()
    @Type(() => Number)
    @IsNumber()
    @Min(0)
    price?: number;

    @IsOptional()
    @IsString()
    name?: string;

    @IsString()
    @IsNotEmpty()
    symbol: string;

    @Type(() => Number)
    @IsPositive()
    @IsNumber(
        { maxDecimalPlaces: QUANTITY_DECIMAL_PLACES },
        { message: `$property must be a number with at most ${QUANTITY_DECIMAL_PLACES} decimal places` },
    )
    @IsDefined({message: '$property is required'})
    quantity: number;
}
