-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "riskBand" "RiskBand",
ADD COLUMN     "riskScore" INTEGER;

-- CreateIndex
CREATE INDEX "orders_brandId_riskBand_idx" ON "orders"("brandId", "riskBand");
