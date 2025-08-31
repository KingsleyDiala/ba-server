# Modular Database Seeding

This directory contains modular seed files for the driving school database. The seed structure has been reorganized from the original monolithic 2,264-line `prisma/seed.ts` file to improve maintainability and modularity.

## Structure

- `index.ts` - Main orchestrator that runs all seed modules in correct dependency order
- `tax-and-pricing.ts` - Seeds tax rates and price list entry types (complete from original seed)
- `roles-and-permissions.ts` - Seeds RBAC roles, permissions, and their assignments
- `license-classes.ts` - Seeds German driving license classes with training details
- `branches-and-vehicles.ts` - Seeds actual branch locations and vehicle fleet data

## Usage

To run all seeds in the correct order:

```bash
cd scripts/seeds
npx tsx index.ts
```

To run individual seed modules:

```bash
npx tsx tax-and-pricing.ts
npx tsx roles-and-permissions.ts
npx tsx license-classes.ts
npx tsx branches-and-vehicles.ts
```

## Data Coverage

### Tax & Pricing (`tax-and-pricing.ts`)

- **4 Tax Rates**: Standard 19% VAT, Tax-free, Pass-through, Reduced 7%
- **29 Price List Entry Types**: Complete list from original seed including Grundbetrag, Fahrstunden, Prüfungsgebühren, etc.

### Roles & Permissions (`roles-and-permissions.ts`)

- **6 Roles**: SUPER_ADMIN, ADMIN, MANAGER, INSTRUCTOR, STUDENT, USER
- **25+ Permissions**: Complete RBAC system with granular permissions
- **Role-Permission Assignments**: Proper hierarchical permission assignment

### License Classes (`license-classes.ts`)

- **German License Categories**: A, A1, A2, AM, B, BE, C, CE, D, DE, T, L
- **Training Details**: Theory hours, practical hours, special requirements
- **Training Chapters**: Complete curriculum content for each license class

### Branches & Vehicles (`branches-and-vehicles.ts`)

- **5 Real Branches**: Actual driving school locations in Germany
- **14 Vehicles**: Complete fleet including cars, motorcycles, trailers, trucks
- **Vehicle Details**: License plates, chassis numbers, transmission types, status

## Benefits

1. **Complete Data Migration**: All working data from original 2,264-line seed file preserved
2. **Modularity**: Each logical group has its own focused file
3. **Maintainability**: Easy to update specific data types without affecting others
4. **Reusability**: Individual modules can run independently for testing
5. **Readability**: Smaller, well-documented files
6. **Testing**: Modules can be tested in isolation
7. **Schema Alignment**: All data properly mapped to actual Prisma models

## Schema Compliance

All seed files use:

- **Correct Model Names**: Matching actual Prisma schema models
- **Valid Field Names**: Using exact field names from schema
- **Proper Data Types**: Aligned with schema requirements
- **Working Relationships**: Preserving all working foreign key relationships

## Migration Notes

This modular structure replaces the original monolithic `prisma/seed.ts` file while preserving all tested and working data. No records were omitted during the restructuring process.
