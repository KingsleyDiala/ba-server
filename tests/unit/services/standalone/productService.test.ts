import { jest, describe, it, expect, beforeEach } from "@jest/globals";

// Mock Prisma client
const mockPrismaProduct = {
  findMany: jest.fn(),
  findFirst: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  updateMany: jest.fn(),
  count: jest.fn(),
};

const mockPrismaProductCategory = {
  findMany: jest.fn(),
  findFirst: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
};

const mockPrismaBusiness = {
  findFirst: jest.fn(),
};

jest.unstable_mockModule("../../../../src/prismaClient.js", () => ({
  default: {
    product: mockPrismaProduct,
    productCategory: mockPrismaProductCategory,
    business: mockPrismaBusiness,
  },
}));

describe("Product Service Tests", () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  // ================================================================
  // getAllProductsService Tests
  // ================================================================
  describe("getAllProductsService", () => {
    it("should return products with pagination", async () => {
      const { getAllProductsService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      const mockProducts = [
        { id: "prod-1", name: "Product 1", unit_price: 100 },
        { id: "prod-2", name: "Product 2", unit_price: 200 },
      ];

      mockPrismaProduct.findMany.mockResolvedValueOnce(mockProducts);
      mockPrismaProduct.count.mockResolvedValueOnce(2);

      const result = await getAllProductsService({
        business_id: "biz-1",
        limit: 10,
        offset: 0,
      });

      expect(result.data).toEqual(mockProducts);
      expect(result.total).toBe(2);
      expect(mockPrismaProduct.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            business_id: "biz-1",
            deleted_at: null,
          }),
        })
      );
    });

    it("should filter products by search term", async () => {
      const { getAllProductsService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      mockPrismaProduct.findMany.mockResolvedValueOnce([]);
      mockPrismaProduct.count.mockResolvedValueOnce(0);

      await getAllProductsService({
        business_id: "biz-1",
        search: "widget",
      });

      expect(mockPrismaProduct.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: expect.arrayContaining([
              expect.objectContaining({ name: expect.objectContaining({ contains: "widget" }) }),
            ]),
          }),
        })
      );
    });

    it("should filter products by status", async () => {
      const { getAllProductsService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      mockPrismaProduct.findMany.mockResolvedValueOnce([]);
      mockPrismaProduct.count.mockResolvedValueOnce(0);

      await getAllProductsService({
        business_id: "biz-1",
        status: "ACTIVE",
      });

      expect(mockPrismaProduct.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: "ACTIVE",
          }),
        })
      );
    });

    it("should filter products by category_id", async () => {
      const { getAllProductsService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      mockPrismaProduct.findMany.mockResolvedValueOnce([]);
      mockPrismaProduct.count.mockResolvedValueOnce(0);

      await getAllProductsService({
        business_id: "biz-1",
        category_id: "cat-1",
      });

      expect(mockPrismaProduct.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            category_id: "cat-1",
          }),
        })
      );
    });
  });

  // ================================================================
  // getProductService Tests
  // ================================================================
  describe("getProductService", () => {
    it("should return a product by ID", async () => {
      const { getProductService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      const mockProduct = {
        id: "prod-1",
        name: "Test Product",
        unit_price: 99.99,
      };

      mockPrismaProduct.findFirst.mockResolvedValueOnce(mockProduct);

      const result = await getProductService("prod-1", "biz-1");

      expect(result).toEqual(mockProduct);
      expect(mockPrismaProduct.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "prod-1", business_id: "biz-1", deleted_at: null },
        })
      );
    });

    it("should throw BadRequestError if ID is missing", async () => {
      const { getProductService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      await expect(getProductService("", "biz-1")).rejects.toThrow(/id.*required/i);
    });

    it("should throw NotFoundError if product does not exist", async () => {
      const { getProductService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      mockPrismaProduct.findFirst.mockResolvedValueOnce(null);

      await expect(getProductService("non-existent", "biz-1")).rejects.toThrow(/not found/i);
    });
  });

  // ================================================================
  // checkProductExistsService Tests
  // ================================================================
  describe("checkProductExistsService", () => {
    it("should return true if product exists by ID", async () => {
      const { checkProductExistsService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      mockPrismaProduct.findFirst.mockResolvedValueOnce({ id: "prod-1" });

      const result = await checkProductExistsService({ id: "prod-1", business_id: "biz-1" });

      expect(result).toBe(true);
    });

    it("should return true if product exists by SKU", async () => {
      const { checkProductExistsService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      mockPrismaProduct.findFirst.mockResolvedValueOnce({ id: "prod-1", sku: "SKU-001" });

      const result = await checkProductExistsService({ sku: "SKU-001", business_id: "biz-1" });

      expect(result).toBe(true);
    });

    it("should return false if product does not exist", async () => {
      const { checkProductExistsService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      mockPrismaProduct.findFirst.mockResolvedValueOnce(null);

      const result = await checkProductExistsService({ id: "non-existent", business_id: "biz-1" });

      expect(result).toBe(false);
    });
  });

  // ================================================================
  // createProductService Tests
  // ================================================================
  describe("createProductService", () => {
    it("should create a product successfully", async () => {
      const { createProductService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      mockPrismaBusiness.findFirst.mockResolvedValueOnce({ id: "biz-1" });
      mockPrismaProduct.findFirst.mockResolvedValueOnce(null); // No SKU conflict

      const newProduct = {
        id: "prod-new",
        name: "New Product",
        unit_price: 49.99,
        business_id: "biz-1",
      };

      mockPrismaProduct.create.mockResolvedValueOnce(newProduct);

      const result = await createProductService({
        business_id: "biz-1",
        name: "New Product",
        unit_price: 49.99,
      });

      expect(result).toEqual(newProduct);
      expect(mockPrismaProduct.create).toHaveBeenCalled();
    });

    it("should throw NotFoundError if business does not exist", async () => {
      const { createProductService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      mockPrismaBusiness.findFirst.mockResolvedValueOnce(null);

      await expect(
        createProductService({
          business_id: "non-existent",
          name: "New Product",
          unit_price: 49.99,
        })
      ).rejects.toThrow(/not found/i);
    });

    it("should throw ConflictError if SKU already exists", async () => {
      const { checkProductExistsService, createProductService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      mockPrismaBusiness.findFirst.mockResolvedValueOnce({ id: "biz-1" });
      // Mock for checkProductExistsService - product with SKU exists
      mockPrismaProduct.findFirst.mockResolvedValueOnce({ id: "existing", sku: "SKU-001" });

      await expect(
        createProductService({
          business_id: "biz-1",
          name: "New Product",
          unit_price: 49.99,
          sku: "SKU-001",
        })
      ).rejects.toThrow();
    });

    it("should throw NotFoundError if category does not exist", async () => {
      const { createProductService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      mockPrismaBusiness.findFirst.mockResolvedValueOnce({ id: "biz-1" });
      mockPrismaProduct.findFirst.mockResolvedValueOnce(null); // No SKU conflict
      mockPrismaProductCategory.findFirst.mockResolvedValueOnce(null);

      await expect(
        createProductService({
          business_id: "biz-1",
          name: "New Product",
          unit_price: 49.99,
          category_id: "non-existent-cat",
        })
      ).rejects.toThrow(/not found/i);
    });

    it("should create product with category", async () => {
      const { createProductService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      mockPrismaBusiness.findFirst.mockResolvedValueOnce({ id: "biz-1" });
      mockPrismaProduct.findFirst.mockResolvedValueOnce(null);
      mockPrismaProductCategory.findFirst.mockResolvedValueOnce({ id: "cat-1", name: "Services" });

      const newProduct = {
        id: "prod-new",
        name: "New Product",
        unit_price: 49.99,
        category_id: "cat-1",
      };

      mockPrismaProduct.create.mockResolvedValueOnce(newProduct);

      const result = await createProductService({
        business_id: "biz-1",
        name: "New Product",
        unit_price: 49.99,
        category_id: "cat-1",
      });

      expect(result.category_id).toBe("cat-1");
    });
  });

  // ================================================================
  // updateProductService Tests
  // ================================================================
  describe("updateProductService", () => {
    it("should update a product successfully", async () => {
      const { updateProductService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      const existingProduct = {
        id: "prod-1",
        name: "Old Name",
        unit_price: 50,
        sku: "SKU-001",
      };

      const updatedProduct = {
        ...existingProduct,
        name: "Updated Name",
        unit_price: 75,
      };

      mockPrismaProduct.findFirst.mockResolvedValueOnce(existingProduct);
      mockPrismaProduct.update.mockResolvedValueOnce(updatedProduct);

      const result = await updateProductService("prod-1", "biz-1", {
        name: "Updated Name",
        unit_price: 75,
      });

      expect(result.name).toBe("Updated Name");
      expect(result.unit_price).toBe(75);
    });

    it("should throw NotFoundError if product does not exist", async () => {
      const { updateProductService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      mockPrismaProduct.findFirst.mockResolvedValueOnce(null);

      await expect(
        updateProductService("non-existent", "biz-1", { name: "Test" })
      ).rejects.toThrow(/not found/i);
    });

    it("should throw ConflictError if updating to existing SKU", async () => {
      const { updateProductService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      const existingProduct = { id: "prod-1", sku: "SKU-001", business_id: "biz-1" };

      mockPrismaProduct.findFirst
        .mockResolvedValueOnce(existingProduct) // Product exists
        .mockResolvedValueOnce({ id: "prod-2", sku: "SKU-002" }); // SKU conflict

      await expect(
        updateProductService("prod-1", "biz-1", { sku: "SKU-002" })
      ).rejects.toThrow();
    });

    it("should throw NotFoundError if new category does not exist", async () => {
      const { updateProductService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      const existingProduct = { id: "prod-1", category_id: "cat-1" };

      mockPrismaProduct.findFirst.mockResolvedValueOnce(existingProduct);
      mockPrismaProductCategory.findFirst.mockResolvedValueOnce(null);

      await expect(
        updateProductService("prod-1", "biz-1", { category_id: "non-existent" })
      ).rejects.toThrow(/not found/i);
    });
  });

  // ================================================================
  // deleteProductsService Tests
  // ================================================================
  describe("deleteProductsService", () => {
    it("should soft delete products successfully", async () => {
      const { deleteProductsService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      mockPrismaProduct.findMany.mockResolvedValueOnce([
        { id: "prod-1" },
        { id: "prod-2" },
      ]);

      mockPrismaProduct.updateMany.mockResolvedValueOnce({ count: 2 });

      const result = await deleteProductsService(["prod-1", "prod-2"], "biz-1");

      expect(result.count).toBe(2);
      expect(mockPrismaProduct.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: { in: ["prod-1", "prod-2"] }, business_id: "biz-1" },
          data: { deleted_at: expect.any(Date) },
        })
      );
    });

    it("should throw BadRequestError if ids array is empty", async () => {
      const { deleteProductsService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      await expect(deleteProductsService([], "biz-1")).rejects.toThrow(/required/i);
    });

    it("should throw NotFoundError if some IDs do not exist", async () => {
      const { deleteProductsService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      mockPrismaProduct.findMany.mockResolvedValueOnce([{ id: "prod-1" }]);

      await expect(
        deleteProductsService(["prod-1", "prod-2"], "biz-1")
      ).rejects.toThrow(/prod-2/i);
    });
  });

  // ================================================================
  // Category Service Tests
  // ================================================================
  describe("getAllCategoriesService", () => {
    it("should return categories for a business", async () => {
      const { getAllCategoriesService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      const mockCategories = [
        { id: "cat-1", name: "Services" },
        { id: "cat-2", name: "Products" },
      ];

      mockPrismaProductCategory.findMany.mockResolvedValueOnce(mockCategories);

      const result = await getAllCategoriesService({ business_id: "biz-1" });

      expect(result).toEqual(mockCategories);
    });

    it("should filter by parent_id", async () => {
      const { getAllCategoriesService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      mockPrismaProductCategory.findMany.mockResolvedValueOnce([]);

      await getAllCategoriesService({ business_id: "biz-1", parent_id: "cat-1" });

      expect(mockPrismaProductCategory.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            parent_id: "cat-1",
          }),
        })
      );
    });
  });

  describe("getCategoryService", () => {
    it("should return a category by ID", async () => {
      const { getCategoryService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      const mockCategory = { id: "cat-1", name: "Services" };

      mockPrismaProductCategory.findFirst.mockResolvedValueOnce(mockCategory);

      const result = await getCategoryService("cat-1", "biz-1");

      expect(result).toEqual(mockCategory);
    });

    it("should throw BadRequestError if ID is missing", async () => {
      const { getCategoryService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      await expect(getCategoryService("", "biz-1")).rejects.toThrow(/id.*required/i);
    });

    it("should throw NotFoundError if category does not exist", async () => {
      const { getCategoryService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      mockPrismaProductCategory.findFirst.mockResolvedValueOnce(null);

      await expect(getCategoryService("non-existent", "biz-1")).rejects.toThrow(/not found/i);
    });
  });

  describe("createCategoryService", () => {
    it("should create a category successfully", async () => {
      const { createCategoryService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      mockPrismaBusiness.findFirst.mockResolvedValueOnce({ id: "biz-1" });
      mockPrismaProductCategory.findFirst.mockResolvedValueOnce(null); // No name conflict

      const newCategory = {
        id: "cat-new",
        name: "New Category",
        business_id: "biz-1",
      };

      mockPrismaProductCategory.create.mockResolvedValueOnce(newCategory);

      const result = await createCategoryService({
        business_id: "biz-1",
        name: "New Category",
      });

      expect(result).toEqual(newCategory);
    });

    it("should throw NotFoundError if business does not exist", async () => {
      const { createCategoryService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      mockPrismaBusiness.findFirst.mockResolvedValueOnce(null);

      await expect(
        createCategoryService({
          business_id: "non-existent",
          name: "New Category",
        })
      ).rejects.toThrow(/not found/i);
    });

    it("should throw ConflictError if category name already exists", async () => {
      const { createCategoryService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      mockPrismaBusiness.findFirst.mockResolvedValueOnce({ id: "biz-1" });
      mockPrismaProductCategory.findFirst.mockResolvedValueOnce({ id: "existing", name: "Services" });

      await expect(
        createCategoryService({
          business_id: "biz-1",
          name: "Services",
        })
      ).rejects.toThrow();
    });

    it("should throw NotFoundError if parent category does not exist", async () => {
      const { createCategoryService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      mockPrismaBusiness.findFirst.mockResolvedValueOnce({ id: "biz-1" });
      mockPrismaProductCategory.findFirst
        .mockResolvedValueOnce(null) // No name conflict
        .mockResolvedValueOnce(null); // Parent not found

      await expect(
        createCategoryService({
          business_id: "biz-1",
          name: "Subcategory",
          parent_id: "non-existent",
        })
      ).rejects.toThrow(/not found/i);
    });
  });

  describe("updateCategoryService", () => {
    it("should update a category successfully", async () => {
      const { updateCategoryService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      const existingCategory = { id: "cat-1", name: "Old Name", parent_id: null };
      const updatedCategory = { ...existingCategory, name: "New Name" };

      mockPrismaProductCategory.findFirst.mockResolvedValueOnce(existingCategory);
      mockPrismaProductCategory.update.mockResolvedValueOnce(updatedCategory);

      const result = await updateCategoryService("cat-1", "biz-1", { name: "New Name" });

      expect(result.name).toBe("New Name");
    });

    it("should throw NotFoundError if category does not exist", async () => {
      const { updateCategoryService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      mockPrismaProductCategory.findFirst.mockResolvedValueOnce(null);

      await expect(
        updateCategoryService("non-existent", "biz-1", { name: "Test" })
      ).rejects.toThrow(/not found/i);
    });

    it("should throw ConflictError if updating to existing name", async () => {
      const { updateCategoryService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      const existingCategory = { id: "cat-1", name: "Old Name", parent_id: null };

      mockPrismaProductCategory.findFirst
        .mockResolvedValueOnce(existingCategory)
        .mockResolvedValueOnce({ id: "cat-2", name: "Existing Name" });

      await expect(
        updateCategoryService("cat-1", "biz-1", { name: "Existing Name" })
      ).rejects.toThrow();
    });

    it("should throw BadRequestError if setting category as its own parent", async () => {
      const { updateCategoryService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      const existingCategory = { id: "cat-1", name: "Category", parent_id: null };

      mockPrismaProductCategory.findFirst.mockResolvedValueOnce(existingCategory);

      await expect(
        updateCategoryService("cat-1", "biz-1", { parent_id: "cat-1" })
      ).rejects.toThrow(/own parent/i);
    });
  });

  describe("deleteCategoryService", () => {
    it("should delete a category successfully", async () => {
      const { deleteCategoryService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      mockPrismaProductCategory.findFirst.mockResolvedValueOnce({
        id: "cat-1",
        _count: { products: 0, children: 0 },
      });

      mockPrismaProductCategory.update.mockResolvedValueOnce({});

      await expect(deleteCategoryService("cat-1", "biz-1")).resolves.not.toThrow();

      expect(mockPrismaProductCategory.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "cat-1" },
          data: { deleted_at: expect.any(Date) },
        })
      );
    });

    it("should throw NotFoundError if category does not exist", async () => {
      const { deleteCategoryService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      mockPrismaProductCategory.findFirst.mockResolvedValueOnce(null);

      await expect(deleteCategoryService("non-existent", "biz-1")).rejects.toThrow(/not found/i);
    });

    it("should throw BadRequestError if category has products", async () => {
      const { deleteCategoryService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      mockPrismaProductCategory.findFirst.mockResolvedValueOnce({
        id: "cat-1",
        _count: { products: 5, children: 0 },
      });

      await expect(deleteCategoryService("cat-1", "biz-1")).rejects.toThrow(/products/i);
    });

    it("should throw BadRequestError if category has children", async () => {
      const { deleteCategoryService } = await import(
        "../../../../src/services/db/standalone/productService.js"
      );

      mockPrismaProductCategory.findFirst.mockResolvedValueOnce({
        id: "cat-1",
        _count: { products: 0, children: 2 },
      });

      await expect(deleteCategoryService("cat-1", "biz-1")).rejects.toThrow(/subcategories/i);
    });
  });
});
