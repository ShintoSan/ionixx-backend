import { Type } from "class-transformer";
import { IsDefined, IsNotEmpty, IsNumber, IsOptional, IsString, Max, Min } from "class-validator";

export class ModelPortfolioDTO {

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
    @Max(100)
    @Min(1)
    @IsNumber({ maxDecimalPlaces: 2 }, { message: '$property must be a number with at most 2 decimal places' })
    @IsDefined({message: '$property is required'})
    sharePercentage: number;
}
