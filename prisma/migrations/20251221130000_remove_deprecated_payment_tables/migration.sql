-- Remove deprecated payment tables (replaced by CreditTransaction)
-- These tables were already empty before removal

-- Drop TrainingPayment table and its relations
DROP TABLE IF EXISTS "TrainingPayment" CASCADE;

-- Drop Ticket table and its relations  
DROP TABLE IF EXISTS "Ticket" CASCADE;

-- Drop Order table and its relations
DROP TABLE IF EXISTS "Order" CASCADE;
