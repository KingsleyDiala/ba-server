import { TrainingHours } from "@prisma/client";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "../../../middleware/appError.js";
import { messages } from "../../../config/messages.js";
import prisma from "../../../prismaClient.js";
import { checkClassExist } from "./classes.js";

// Return all training details
async function getAllTrainingDetailsService() {
  const record = await prisma.trainingHours.findMany({
    where: { deleted_at: null },
    include: {
      class: true,
    },
  });
  return record;
}

// Return single drivingInstructor
async function getSingleTrainingDetailService(id: string) {
  if (!id) throw new BadRequestError("Id is required");

  const training = await checkTrainingDetailExists(id);

  if (!training) throw new NotFoundError(messages.notFound(id));

  const record = await prisma.trainingHours.findFirst({
    where: { id: id, deleted_at: null },
    include: {
      class: true,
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
    throw new BadRequestError("Provide a valid class id.");
  }

  if (props.duplicate_class_details && !props.duplicate_class_id) {
    throw new BadRequestError("Provide a class id to be duplicated.");
  }

  if (!props.duplicate_class_details) {
    if (
      props.mandatory_hours === undefined ||
      !props.type ||
      props.mins_per_hour === undefined
    )
      throw new BadRequestError(
        "Provide the training type with mandatory hours and mins per hour."
      );
  }

  // check that class is valid
  if (!(await checkClassExist(props.class_id))) {
    throw new NotFoundError(messages.notFound(props.class_id));
  }

  if (
    props.duplicate_class_details &&
    !(await checkClassExist(props.duplicate_class_id))
  ) {
    throw new NotFoundError(messages.notFound(props.duplicate_class_id));
  }

  // Validate type
  if (!props.duplicate_class_details) {
    const records = await prisma.trainingHours.findFirst({
      where: { class_id: props.class_id, type: props.type, deleted_at: null },
      include: { class: true },
    });
    if (records) {
      throw new ConflictError(
        `Die Klasse ${records.class.name} hat bereits der ${props.type}. Wähle eine andere Ausbildungsart.`,
        { duplicate: records }
      );
    }
  }

  // Append additional fields and return
  if (!props.duplicate_class_details) {
    const record = await prisma.trainingHours.create({
      data: {
        class: { connect: { id: props.class_id } },
        mandatory_hours: props.mandatory_hours,
        type: props.type,
        mins_per_hour: props.mins_per_hour,
      },
      include: {
        class: true,
      },
    });

    return record;
  } else {
    const details = await prisma.trainingHours.findMany({
      where: { class_id: props.duplicate_class_id, deleted_at: null },
    });

    // Create many training details
    await prisma.trainingHours.createMany({
      data: details.map((detail) => {
        return {
          mandatory_hours: detail.mandatory_hours,
          type: detail.type,
          class_id: props.class_id,
          mins_per_hour: detail.mins_per_hour,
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
    });

    return records;
  }
}

interface IUpdateTrainingDetailProps {
  id: string;
  payload: {
    class_id?: string;
    mandatory_hours?: number;
    type?: string;
    mins_per_hour: number;
  };
}

// Update training details
async function updateTrainingDetailsService(
  props: IUpdateTrainingDetailProps
): Promise<TrainingHours> {
  // Validate props
  if (!props.id) {
    throw new BadRequestError("Provide a valid class id.");
  }

  // Trow error if training details doesn't exist
  if (!(await checkTrainingDetailExists(props.id))) {
    throw new NotFoundError(messages.notFound(props.id));
  }

  // check that class is valid
  if (
    props.payload.class_id &&
    !(await checkClassExist(props.payload.class_id))
  ) {
    throw new NotFoundError(messages.notFound(props.payload.class_id));
  }

  // Get record to update
  const trainingToUpdate = await prisma.trainingHours.findUnique({
    where: { id: props.id },
  });

  // Insure new class does not already have duplicate types
  if (props.payload.class_id) {
    const records = await prisma.trainingHours.findFirst({
      where: {
        class_id: props.payload.class_id,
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
  if (props.payload.type) {
    const records = await prisma.trainingHours.findFirst({
      where: {
        class_id: trainingToUpdate.class_id,
        type: props.payload.type,
        deleted_at: null,
      },
      include: { class: true },
    });
    if (records) {
      throw new ConflictError(
        `Die Klasse ${records.class.name} hat bereits der ${props.payload.type}. Wähle eine andere Ausbildungsart.`,
        { duplicate: records }
      );
    }
  }

  const record = await prisma.trainingHours.update({
    where: { id: props.id },
    data: props.payload,
    include: {
      class: true,
    },
  });

  return record;
}

// Delete training details
async function deleteTrainingDetailsService(ids: string[]): Promise<boolean> {
  // Check if 'ids' is provided and is an array
  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    throw new BadRequestError("Invalid or missing training detail IDs.");
  }

  // Fetch all training details with the provided IDs
  const existingTrainings = await prisma.trainingHours.findMany({
    where: { id: { in: ids } },
    select: { id: true },
  });

  // Extract the IDs of the existing training details
  const existingIds = existingTrainings.map(
    (trainingHours) => trainingHours.id
  );

  // Identify any missing IDs
  const missingIds = ids.filter((id) => !existingIds.includes(id));

  // Throw an error if any IDs are missing
  if (missingIds.length > 0) {
    throw new NotFoundError(
      `Record not found! Cannot delete record with IDs: ${missingIds.join(
        ", "
      )}.`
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
async function validateTrainingTrainingDetails(
  ids: string | string[]
): Promise<void> {
  if (!ids) throw new BadRequestError("Provide an training detail's id.");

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
      const trainingHours = records.map((x) => x.id);
      const invalidIds = ids.filter((id) => !trainingHours.includes(id));

      if (invalidIds.length > 0) {
        throw new NotFoundError(
          `Invalid training detail ids: ${invalidIds.join(", ")}`
        );
      }
    }
  } else {
    const record = await prisma.trainingHours.findUnique({
      where: { id: ids },
    });

    if (!record)
      throw new NotFoundError(`Invalid training detail id: ${record}`);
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
