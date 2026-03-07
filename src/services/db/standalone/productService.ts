import {
  Prisma,
  Product,
  ProductCategory,
  ProductStatus,
  ProductType,
  RecurrenceFrequency,
} from "@prisma/client";
import prisma from "../../../prismaClient.js";
import { BadRequestError, ConflictError, NotFoundError } from "@/middleware/appError.js";
import { createServiceMessages, serviceMessages } from "@/utils/service-translation-helper.js";

// ============================================================
// Types
// ============================================================

export type CreateProductInput = {
  business_id: string;
  name: string;
  description?: string | null;
  unit_price: number;
  currency?: string;
  tax_rate?: number;
  sku?: string | null;
  unit?: string | null;
  category_id?: string | null;
  product_type?: ProductType;
  is_recurring?: boolean;
  default_frequency?: RecurrenceFrequency | null;
};

export type UpdateProductInput = Partial<Omit<CreateProductInput, "business_id">> & {
  status?: ProductStatus;
};

export type ProductListParams = {
  business_id: string;
  search?: string;
  status?: ProductStatus;
  product_type?: ProductType;
  category_id?: string;
  limit?: number;
  offset?: number;
};

export type CreateCategoryInput = {
  business_id: string;
  name: string;
  description?: string | null;
  parent_id?: string | null;
};

export type UpdateCategoryInput = Partial<Omit<CreateCategoryInput, "business_id">>;

export type CategoryListParams = {
  business_id: string;
  parent_id?: string | null;
};

// ============================================================
// Include Objects
// ============================================================

export const productInclude: Prisma.ProductInclude = {
  category: true,
  business: {
    select: {
      id: true,
      name: true,
    },
  },
};

export const productListInclude: Prisma.ProductInclude = {
  category: {
    select: {
      id: true,
      name: true,
    },
  },
};

export const categoryInclude: Prisma.ProductCategoryInclude = {
  parent: {
    select: {
      id: true,
      name: true,
    },
  },
  children: {
    select: {
      id: true,
      name: true,
    },
  },
  _count: {
    select: {
      products: { where: { deleted_at: null } },
    },
  },
};

// ============================================================
// Product Service Functions
// ============================================================

/**
 * Get all products for a business with optional filtering
 */
export async function getAllProductsService(
  params: ProductListParams,
  _language?: string
): Promise<{ data: Product[]; total: number }> {
  const { business_id, search, status, product_type, category_id, limit, offset } = params;

  const where: Prisma.ProductWhereInput = {
    business_id,
    deleted_at: null,
  };

  // Filter by status
  if (status) {
    where.status = status;
  }

  // Filter by product type
  if (product_type) {
    where.product_type = product_type;
  }

  // Filter by category
  if (category_id) {
    where.category_id = category_id;
  }

  // Search by name, description, or SKU
  if (search && search.trim().length > 0) {
    const searchTerm = search.trim();
    where.OR = [
      { name: { contains: searchTerm, mode: "insensitive" } },
      { description: { contains: searchTerm, mode: "insensitive" } },
      { sku: { contains: searchTerm, mode: "insensitive" } },
    ];
  }

  const [data, total] = await Promise.all([
    prisma.product.findMany({
      where,
      include: productListInclude,
      orderBy: { name: "asc" },
      ...(limit && { take: limit }),
      ...(offset && { skip: offset }),
    }),
    prisma.product.count({ where }),
  ]);

  return { data, total };
}

/**
 * Get a single product by ID
 */
export async function getProductService(
  id: string,
  business_id: string,
  language?: string
): Promise<Product> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  if (!id) {
    throw new BadRequestError(messages.validation.idRequired("product"));
  }

  const product = await prisma.product.findFirst({
    where: {
      id,
      business_id,
      deleted_at: null,
    },
    include: productInclude,
  });

  if (!product) {
    throw new NotFoundError(messages.validation.recordNotFound("Product"));
  }

  return product;
}

/**
 * Check if a product exists by ID or SKU within a business
 */
export async function checkProductExistsService(params: {
  id?: string;
  sku?: string;
  business_id: string;
}): Promise<boolean> {
  const { id, sku, business_id } = params;

  const product = await prisma.product.findFirst({
    where: {
      OR: [...(id ? [{ id }] : []), ...(sku ? [{ sku, business_id }] : [])],
      deleted_at: null,
    },
  });

  return !!product;
}

/**
 * Create a new product
 */
export async function createProductService(
  data: CreateProductInput,
  language?: string
): Promise<Product> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  // Verify business exists
  const businessExists = await prisma.business.findFirst({
    where: { id: data.business_id, deleted_at: null },
  });

  if (!businessExists) {
    throw new NotFoundError(messages.validation.recordNotFound("Business"));
  }

  // Check if SKU already exists for this business
  if (data.sku) {
    const skuExists = await checkProductExistsService({
      sku: data.sku,
      business_id: data.business_id,
    });
    if (skuExists) {
      throw new ConflictError(messages.validation.alreadyExists("Product with this SKU"));
    }
  }

  // Verify category exists if provided
  if (data.category_id) {
    const categoryExists = await prisma.productCategory.findFirst({
      where: {
        id: data.category_id,
        business_id: data.business_id,
        deleted_at: null,
      },
    });
    if (!categoryExists) {
      throw new NotFoundError(messages.validation.recordNotFound("Category"));
    }
  }

  const product = await prisma.product.create({
    data: {
      business_id: data.business_id,
      name: data.name,
      description: data.description,
      unit_price: data.unit_price,
      currency: data.currency || "EUR",
      tax_rate: data.tax_rate ?? 0.19,
      sku: data.sku,
      unit: data.unit,
      category_id: data.category_id,
      product_type: data.product_type || "SERVICE",
      is_recurring: data.is_recurring ?? false,
      default_frequency: data.default_frequency,
    },
    include: productInclude,
  });

  return product;
}

/**
 * Update a product
 */
export async function updateProductService(
  id: string,
  business_id: string,
  data: UpdateProductInput,
  language?: string
): Promise<Product> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  // Check if product exists
  const existingProduct = await prisma.product.findFirst({
    where: { id, business_id, deleted_at: null },
  });

  if (!existingProduct) {
    throw new NotFoundError(messages.validation.recordNotFound("Product"));
  }

  // If SKU is being changed, check for conflicts
  if (data.sku && data.sku !== existingProduct.sku) {
    const skuExists = await prisma.product.findFirst({
      where: {
        sku: data.sku,
        business_id,
        id: { not: id },
        deleted_at: null,
      },
    });

    if (skuExists) {
      throw new ConflictError(messages.validation.alreadyExists("Product with this SKU"));
    }
  }

  // Verify category exists if being changed
  if (data.category_id && data.category_id !== existingProduct.category_id) {
    const categoryExists = await prisma.productCategory.findFirst({
      where: {
        id: data.category_id,
        business_id,
        deleted_at: null,
      },
    });
    if (!categoryExists) {
      throw new NotFoundError(messages.validation.recordNotFound("Category"));
    }
  }

  const updated = await prisma.product.update({
    where: { id },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.description !== undefined && { description: data.description }),
      ...(data.unit_price !== undefined && { unit_price: data.unit_price }),
      ...(data.currency !== undefined && { currency: data.currency }),
      ...(data.tax_rate !== undefined && { tax_rate: data.tax_rate }),
      ...(data.sku !== undefined && { sku: data.sku }),
      ...(data.unit !== undefined && { unit: data.unit }),
      ...(data.category_id !== undefined && { category_id: data.category_id }),
      ...(data.product_type !== undefined && { product_type: data.product_type }),
      ...(data.is_recurring !== undefined && { is_recurring: data.is_recurring }),
      ...(data.default_frequency !== undefined && { default_frequency: data.default_frequency }),
      ...(data.status !== undefined && { status: data.status }),
    },
    include: productInclude,
  });

  return updated;
}

/**
 * Soft delete products
 */
export async function deleteProductsService(
  ids: string[],
  business_id: string,
  language?: string
): Promise<Prisma.BatchPayload> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    throw new BadRequestError(messages.validation.idsRequired("product"));
  }

  // Validate all IDs exist for this business
  const existingProducts = await prisma.product.findMany({
    where: {
      id: { in: ids },
      business_id,
      deleted_at: null,
    },
    select: { id: true },
  });

  const existingIds = existingProducts.map(p => p.id);
  const invalidIds = ids.filter(id => !existingIds.includes(id));

  if (invalidIds.length > 0) {
    throw new NotFoundError(messages.validation.invalidIds("product", invalidIds.join(", ")));
  }

  // Soft delete
  const result = await prisma.product.updateMany({
    where: { id: { in: ids }, business_id },
    data: { deleted_at: new Date() },
  });

  return result;
}

// ============================================================
// Category Service Functions
// ============================================================

/**
 * Get all categories for a business
 */
export async function getAllCategoriesService(
  params: CategoryListParams,
  _language?: string
): Promise<ProductCategory[]> {
  const { business_id, parent_id } = params;

  const where: Prisma.ProductCategoryWhereInput = {
    business_id,
    deleted_at: null,
  };

  // Filter by parent (null = root categories)
  if (parent_id !== undefined) {
    where.parent_id = parent_id;
  }

  const categories = await prisma.productCategory.findMany({
    where,
    include: categoryInclude,
    orderBy: { name: "asc" },
  });

  return categories;
}

/**
 * Get a single category by ID
 */
export async function getCategoryService(
  id: string,
  business_id: string,
  language?: string
): Promise<ProductCategory> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  if (!id) {
    throw new BadRequestError(messages.validation.idRequired("category"));
  }

  const category = await prisma.productCategory.findFirst({
    where: {
      id,
      business_id,
      deleted_at: null,
    },
    include: categoryInclude,
  });

  if (!category) {
    throw new NotFoundError(messages.validation.recordNotFound("Category"));
  }

  return category;
}

/**
 * Create a new category
 */
export async function createCategoryService(
  data: CreateCategoryInput,
  language?: string
): Promise<ProductCategory> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  // Verify business exists
  const businessExists = await prisma.business.findFirst({
    where: { id: data.business_id, deleted_at: null },
  });

  if (!businessExists) {
    throw new NotFoundError(messages.validation.recordNotFound("Business"));
  }

  // Check for duplicate name within same parent
  const nameExists = await prisma.productCategory.findFirst({
    where: {
      name: data.name,
      business_id: data.business_id,
      parent_id: data.parent_id || null,
      deleted_at: null,
    },
  });

  if (nameExists) {
    throw new ConflictError(messages.validation.alreadyExists("Category with this name"));
  }

  // Verify parent category exists if provided
  if (data.parent_id) {
    const parentExists = await prisma.productCategory.findFirst({
      where: {
        id: data.parent_id,
        business_id: data.business_id,
        deleted_at: null,
      },
    });
    if (!parentExists) {
      throw new NotFoundError(messages.validation.recordNotFound("Parent category"));
    }
  }

  const category = await prisma.productCategory.create({
    data: {
      business_id: data.business_id,
      name: data.name,
      description: data.description,
      parent_id: data.parent_id,
    },
    include: categoryInclude,
  });

  return category;
}

/**
 * Update a category
 */
export async function updateCategoryService(
  id: string,
  business_id: string,
  data: UpdateCategoryInput,
  language?: string
): Promise<ProductCategory> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  // Check if category exists
  const existingCategory = await prisma.productCategory.findFirst({
    where: { id, business_id, deleted_at: null },
  });

  if (!existingCategory) {
    throw new NotFoundError(messages.validation.recordNotFound("Category"));
  }

  // If name is being changed, check for duplicates
  if (data.name && data.name !== existingCategory.name) {
    const nameExists = await prisma.productCategory.findFirst({
      where: {
        name: data.name,
        business_id,
        parent_id: data.parent_id !== undefined ? data.parent_id : existingCategory.parent_id,
        id: { not: id },
        deleted_at: null,
      },
    });

    if (nameExists) {
      throw new ConflictError(messages.validation.alreadyExists("Category with this name"));
    }
  }

  // Prevent circular parent reference
  if (data.parent_id === id) {
    throw new BadRequestError("Category cannot be its own parent");
  }

  // Verify new parent exists if being changed
  if (data.parent_id && data.parent_id !== existingCategory.parent_id) {
    const parentExists = await prisma.productCategory.findFirst({
      where: {
        id: data.parent_id,
        business_id,
        deleted_at: null,
      },
    });
    if (!parentExists) {
      throw new NotFoundError(messages.validation.recordNotFound("Parent category"));
    }
  }

  const updated = await prisma.productCategory.update({
    where: { id },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.description !== undefined && { description: data.description }),
      ...(data.parent_id !== undefined && { parent_id: data.parent_id }),
    },
    include: categoryInclude,
  });

  return updated;
}

/**
 * Soft delete a category (only if no products are assigned)
 */
export async function deleteCategoryService(
  id: string,
  business_id: string,
  language?: string
): Promise<void> {
  const messages = language ? createServiceMessages(language) : serviceMessages;

  // Check if category exists
  const category = await prisma.productCategory.findFirst({
    where: { id, business_id, deleted_at: null },
    include: {
      _count: {
        select: {
          products: { where: { deleted_at: null } },
          children: { where: { deleted_at: null } },
        },
      },
    },
  });

  if (!category) {
    throw new NotFoundError(messages.validation.recordNotFound("Category"));
  }

  // Check if category has products
  if (category._count.products > 0) {
    throw new BadRequestError("Cannot delete category with assigned products");
  }

  // Check if category has children
  if (category._count.children > 0) {
    throw new BadRequestError("Cannot delete category with subcategories");
  }

  // Soft delete
  await prisma.productCategory.update({
    where: { id },
    data: { deleted_at: new Date() },
  });
}
