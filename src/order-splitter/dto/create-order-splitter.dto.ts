import { Type } from "class-transformer";
import { ApiProperty } from "@nestjs/swagger";
import { ArrayNotEmpty, IsArray, IsDefined, IsEnum, IsNotEmpty, IsNumber, IsPositive, IsString, Max, ValidateNested } from "class-validator";
import { ModelPortfolioDTO } from "./model-portfolio.dto";
import { SumEquals } from "../../common/validators/sum-equals.validator";
import { UniqueBy } from "../../common/validators/unique-by.validator";
import { ToUpperCase } from "../../common/transformers/to-upper-case";
import { MAX_TOTAL_AMOUNT } from "../../common/constant";

export enum orderType {
    BUY = "BUY",
    SELL = "SELL",
}

export class CreateOrderSplitterDto {
    @ApiProperty({ enum: orderType, example: orderType.BUY, description: 'Case-insensitive; stored uppercase' })
    @ToUpperCase()
    @IsEnum(orderType, { message: '$property must be one of: BUY, SELL' })
    @IsDefined({message: '$property is required.'})
    type: orderType;

    @ApiProperty({
        example: 100,
        exclusiveMinimum: true,
        minimum: 0,
        maximum: MAX_TOTAL_AMOUNT,
        description: 'Total amount (USD) to split across the model portfolio. Positive, at most 2 decimal places.',
    })
    @Type(() => Number)
    @Max(MAX_TOTAL_AMOUNT)
    @IsPositive()
    @IsNumber({ maxDecimalPlaces: 2 }, { message: '$property must be a number with at most 2 decimal places' })
    @IsDefined({message: '$property is required.'})
    totalAmount: number;

    @ApiProperty({ example: 'Growth' })
    @IsString()
    @IsNotEmpty()
    modelName: string;

    @ApiProperty({
        type: () => [ModelPortfolioDTO],
        minItems: 1,
        description: 'Stocks in the model portfolio. Each symbol at most once; sharePercentage must total exactly 100.',
    })
    @SumEquals('sharePercentage', 100)
    @UniqueBy('symbol')
    @ValidateNested({ each: true })
    @ArrayNotEmpty()
    @IsArray()
    @Type(() => ModelPortfolioDTO)
    model: ModelPortfolioDTO[];
}