-- DropForeignKey
ALTER TABLE "DocumentTemplate" DROP CONSTRAINT "DocumentTemplate_branch_id_fkey";

-- CreateTable
CREATE TABLE "_BranchToDocumentTemplate" (
    "A" VARCHAR(50) NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_BranchToDocumentTemplate_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "_BranchToDocumentTemplate_B_index" ON "_BranchToDocumentTemplate"("B");

-- AddForeignKey
ALTER TABLE "_BranchToDocumentTemplate" ADD CONSTRAINT "_BranchToDocumentTemplate_A_fkey" FOREIGN KEY ("A") REFERENCES "Branch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_BranchToDocumentTemplate" ADD CONSTRAINT "_BranchToDocumentTemplate_B_fkey" FOREIGN KEY ("B") REFERENCES "DocumentTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
