import { Type } from "class-transformer";
import { ArrayNotEmpty, IsArray, IsDefined, IsNotEmpty, IsString, IsUUID, ValidateNested } from "class-validator";
import { randomUUID } from "node:crypto";
import { ModelPortfolioDTO } from "./model-portfolio.dto";
import { SumEquals } from "../../common/validators/sum-equals.validator";

export enum orderType {
    BUY = "BUY",
    SELL = "SELL",
}

export class CreateOrderSplitterDto {
    @IsUUID()
    uuid: string = randomUUID();

    // @IsNotEmpty()
    @IsDefined({message: '$property is required.'})
    type: orderType | string;

    // @IsNotEmpty()
    @IsDefined({message: '$property is required.'})
    totalAmount: number;

    @IsString()
    @IsNotEmpty()
    modelName: string;

    @SumEquals('sharePercentage', 100)
    @ValidateNested({ each: true })
    @ArrayNotEmpty()
    @IsArray()
    @Type(() => ModelPortfolioDTO)
    model: ModelPortfolioDTO[];
}