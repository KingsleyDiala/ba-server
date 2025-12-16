import { Prisma, TrainingHours, TrainingHoursType } from "@prisma/client";
import { BadRequestError, ConflictError, NotFoundError } from "@/middleware/appError.js";
import { messages } from "@/config/messages.js";
import { serviceMessages } from "@/utils/service-translation-helper.js";
import prisma from "../../../prismaClient.js";
import { checkClassExist } from "./classes.js";
import { priceListEntryTypeService } from "./priceLists.js";

/**
 * Maps a product name to a TrainingHoursType enum value.
 * This is used to maintain backward compatibility with the old string-based type system.
 */
function mapProductNameToTrainingType(productName: string): TrainingHoursType {
  const lowerName = productName.toLowerCase();

  if (lowerName.includes("theorie") || lowerName.includes("theory")) {
    return TrainingHoursType.THEORY;
  }
  if (lowerName.includes("autobahn") || lowerName.includes("highway")) {
    return TrainingHoursType.SPECIAL_HIGHWAY;
  }
  if (
    lowerName.includes("überland") ||
    lowerName.includes("uberland") ||
    lowerName.includes("rural")
  ) {
    return TrainingHoursType.SPECIAL_RURAL;
  }
  if (
    lowerName.includes("nacht") ||
    lowerName.includes("night") ||
    lowerName.includes("beleuchtung")
  ) {
    return TrainingHoursType.SPECIAL_NIGHT;
  }
  if (lowerName.includes("simulator")) {
    return TrainingHoursType.SIMULATOR;
  }
  // Default to PRACTICAL for all driving-related types
  return TrainingHoursType.PRACTICAL;
}

// Return all training details (only for active classes)
async function getAllTrainingDetailsService() {
  const record = await prisma.trainingHours.findMany({
    where: {
      deleted_at: null,
      class: {
        is_active: true,
        deleted_at: null,
      },
    },
    include: {
      class: true,
      product: true,
    },
  });
  return record;
}

// Return single drivingInstructor
async function getSingleTrainingDetailService(id: string) {
  if (!id) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("ID"));
  }

  const training = await checkTrainingDetailExists(id);

  if (!training) {
    throw new NotFoundError(messages.notFound(id));
  }

  const record = await prisma.trainingHours.findFirst({
    where: { id: id, deleted_at: null },
    include: {
      class: true,
      product: true,
    },
  });

  return record;
}

export interface createTrainingDetailData {
  class_id: string;
  mandatory_hours?: number;
  mins_per_hour?: number;
  type?: string;
  duplicate_class_details?: boolean;
  duplicate_class_id?: string;
}
// Create a new training detail
async function createTrainingDetailService(
  props: createTrainingDetailData
): Promise<TrainingHours | TrainingHours[]> {
  if (!props.class_id) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("class ID"));
  }

  // Validate Price list entry type / product
  if (!(await priceListEntryTypeService.exists(props.type))) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("training type"));
  }

  if (props.duplicate_class_details && !props.duplicate_class_id) {
    throw new BadRequestError(
      serviceMessages.validation.fieldRequired("class ID to be duplicated")
    );
  }

  if (!props.duplicate_class_details) {
    if (props.mandatory_hours === undefined || !props.type || props.mins_per_hour === undefined) {
      throw new BadRequestError(
        "Provide the training type with mandatory hours and mins per hour."
      );
    }
  }

  // check that class is valid
  if (!(await checkClassExist(props.class_id))) {
    throw new NotFoundError(messages.notFound(props.class_id));
  }

  if (props.duplicate_class_details && !(await checkClassExist(props.duplicate_class_id))) {
    throw new NotFoundError(messages.notFound(props.duplicate_class_id));
  }

  // Validate type
  // Get product info early to determine the training type
  const product = await priceListEntryTypeService.getById(props.type);
  const trainingType = mapProductNameToTrainingType(product.name);

  if (!props.duplicate_class_details) {
    const records = await prisma.trainingHours.findFirst({
      where: { class_id: props.class_id, type: trainingType, deleted_at: null },
      include: { class: true },
    });
    if (records) {
      throw new ConflictError(
        `Die Klasse ${records.class.name} hat bereits der ${product.name}. Wähle eine andere Ausbildungsart.`,
        { duplicate: records }
      );
    }
  }

  // Ensure that type which is Ausbildungsart and class_id are not existing simultaneously in a record
  const existing = await prisma.trainingHours.findFirst({
    where: {
      class_id: props.class_id,
      product_id: props.type,
      deleted_at: null,
    },
  });
  if (existing) {
    throw new ConflictError(
      `Die Klasse hat bereits der ${product.name}. Wähle eine andere Ausbildungsart.`,
      { duplicate: existing }
    );
  }

  // Append additional fields and return
  if (!props.duplicate_class_details) {
    const record = await prisma.trainingHours.create({
      data: {
        class: { connect: { id: props.class_id } },
        mandatory_hours: props.mandatory_hours,
        type: trainingType,
        mins_per_hour: props.mins_per_hour,
        product: { connect: { id: props.type } },
      },
      include: {
        class: true,
        product: true,
      },
    });

    return record;
  } else {
    const details = await prisma.trainingHours.findMany({
      where: { class_id: props.duplicate_class_id, deleted_at: null },
    });

    // Create many training details
    await prisma.trainingHours.createMany({
      data: details.map(detail => {
        return {
          mandatory_hours: detail.mandatory_hours,
          type: detail.type,
          class_id: props.class_id,
          mins_per_hour: detail.mins_per_hour,
          product: { connect: { id: detail.product_id } },
        };
      }),
    });

    // Get all created records
    const records = await prisma.trainingHours.findMany({
      where: {
        deleted_at: null,
        class_id: props.class_id,
        created_at: {
          gte: new Date(Date.now() - 2000), // Records created in the last second
        },
      },
      include: {
        class: true,
        product: true,
      },
    });

    return records;
  }
}

// Update training details
async function updateTrainingDetailsService(
  id: string,
  payload: {
    class_id?: string;
    mandatory_hours?: number;
    type?: string;
    mins_per_hour: number;
  }
): Promise<TrainingHours> {
  // Validate props
  if (!id) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("class ID"));
  }

  // Trow error if training details doesn't exist
  if (!(await checkTrainingDetailExists(id))) {
    throw new NotFoundError(messages.notFound(id));
  }

  // Validate Price list entry type / product
  if (payload.type && !(await priceListEntryTypeService.exists(payload.type))) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("training type"));
  }

  // check that class is valid
  if (payload.class_id && !(await checkClassExist(payload.class_id))) {
    throw new NotFoundError(messages.notFound(payload.class_id));
  }

  // Get record to update
  const trainingToUpdate = await prisma.trainingHours.findUnique({
    where: { id },
  });

  // Insure new class does not already have duplicate types
  if (payload.class_id) {
    const records = await prisma.trainingHours.findFirst({
      where: {
        class_id: payload.class_id,
        type: trainingToUpdate.type,
        deleted_at: null,
      },
      include: { class: true },
    });
    if (records) {
      throw new ConflictError(
        `Die Klasse ${records.class.name} hat bereits der ${trainingToUpdate.type}. Wähle eine andere Klasse.`,
        { duplicate: records }
      );
    }
  }

  // Insure new type does not a duplicate in the class category
  let newTrainingType: TrainingHoursType | undefined;
  if (payload.type) {
    const productForType = await priceListEntryTypeService.getById(payload.type);
    newTrainingType = mapProductNameToTrainingType(productForType.name);

    const records = await prisma.trainingHours.findFirst({
      where: {
        class_id: trainingToUpdate.class_id,
        type: newTrainingType,
        deleted_at: null,
        id: { not: id },
      },
      include: { class: true },
    });
    if (records) {
      throw new ConflictError(
        `Die Klasse ${records.class.name} hat bereits der ${productForType.name}. Wähle eine andere Ausbildungsart.`,
        { duplicate: records }
      );
    }
  }

  const product = payload.type && (await priceListEntryTypeService.getById(payload.type));

  // If payload.type or payload.class_id exist, ensure that it will not cause a duplicate
  if ((payload.type || payload.class_id) && product) {
    const newClassId = payload.class_id ?? trainingToUpdate.class_id;
    const typeToCheck = newTrainingType ?? trainingToUpdate.type;

    const duplicate = await prisma.trainingHours.findFirst({
      where: {
        id: { not: id },
        class_id: newClassId,
        type: typeToCheck,
        deleted_at: null,
      },
    });

    if (duplicate) {
      throw new ConflictError(
        `Die Klasse hat bereits der ${product.name}. Wähle eine andere Ausbildungsart oder Klasse.`,
        { duplicate }
      );
    }
  }

  // Build update data without spreading payload.type (which is product ID, not TrainingHoursType)
  const data: Prisma.TrainingHoursUpdateInput = {};
  if (payload.class_id !== undefined) {
    data.class = { connect: { id: payload.class_id } };
  }
  if (payload.mandatory_hours !== undefined) {
    data.mandatory_hours = payload.mandatory_hours;
  }
  if (product !== undefined && payload.type && newTrainingType) {
    data.type = newTrainingType;
    data.product = { connect: { id: payload.type } };
  }
  if (payload.mins_per_hour !== undefined) {
    data.mins_per_hour = payload.mins_per_hour;
  }

  const record = await prisma.trainingHours.update({
    where: { id },
    data,
    include: {
      class: true,
      product: true,
    },
  });

  return record;
}

// Delete training details
async function deleteTrainingDetailsService(ids: string[]): Promise<boolean> {
  // Check if 'ids' is provided and is an array
  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("training detail IDs"));
  }

  // Fetch all training details with the provided IDs
  const existingTrainings = await prisma.trainingHours.findMany({
    where: { id: { in: ids } },
    select: { id: true },
  });

  // Extract the IDs of the existing training details
  const existingIds = existingTrainings.map(trainingHours => trainingHours.id);

  // Identify any missing IDs
  const missingIds = ids.filter(id => !existingIds.includes(id));

  // Throw an error if any IDs are missing
  if (missingIds.length > 0) {
    throw new NotFoundError(
      `Record not found! Cannot delete record with IDs: ${missingIds.join(", ")}.`
    );
  }

  await prisma.drivingInstructor.updateMany({
    where: { id: { in: ids } },
    data: { deleted_at: new Date() },
  });

  return true;
}

// Check training details exist
async function checkTrainingDetailExists(id: string): Promise<boolean> {
  const record = await prisma.trainingHours.findUnique({
    where: { id, deleted_at: null },
  });

  return record ? true : false;
}

// Validate Training detail
async function validateTrainingTrainingDetails(ids: string | string[]): Promise<void> {
  if (!ids) {
    throw new BadRequestError(serviceMessages.validation.fieldRequired("training detail ID"));
  }

  if (Array.isArray(ids)) {
    const records = await prisma.trainingHours.findMany({
      where: {
        id: { in: ids },
        deleted_at: null,
      },
      select: { id: true },
    });

    // Check that all ids are valid
    if (records.length < ids.length) {
      // Extract missing ids
      const trainingHours = records.map(x => x.id);
      const invalidIds = ids.filter(id => !trainingHours.includes(id));

      if (invalidIds.length > 0) {
        throw new NotFoundError(
          serviceMessages.validation.invalidIds("training detail", invalidIds.join(", "))
        );
      }
    }
  } else {
    const record = await prisma.trainingHours.findUnique({
      where: { id: ids },
    });

    if (!record) {
      throw new NotFoundError(serviceMessages.validation.recordNotFound("Training detail"));
    }
  }
}

export {
  validateTrainingTrainingDetails,
  getSingleTrainingDetailService,
  createTrainingDetailService,
  updateTrainingDetailsService,
  deleteTrainingDetailsService,
  getAllTrainingDetailsService,
};
