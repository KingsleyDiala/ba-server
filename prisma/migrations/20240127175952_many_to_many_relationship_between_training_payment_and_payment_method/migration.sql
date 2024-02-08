-- CreateTable
CREATE TABLE "_StudentPaymentMethodToTrainingPayment" (
    "A" VARCHAR(50) NOT NULL,
    "B" VARCHAR(50) NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "_StudentPaymentMethodToTrainingPayment_AB_unique" ON "_StudentPaymentMethodToTrainingPayment"("A", "B");

-- CreateIndex
CREATE INDEX "_StudentPaymentMethodToTrainingPayment_B_index" ON "_StudentPaymentMethodToTrainingPayment"("B");

-- AddForeignKey
ALTER TABLE "_StudentPaymentMethodToTrainingPayment" ADD CONSTRAINT "_StudentPaymentMethodToTrainingPayment_A_fkey" FOREIGN KEY ("A") REFERENCES "StudentPaymentMethod"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_StudentPaymentMethodToTrainingPayment" ADD CONSTRAINT "_StudentPaymentMethodToTrainingPayment_B_fkey" FOREIGN KEY ("B") REFERENCES "TrainingPayment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
