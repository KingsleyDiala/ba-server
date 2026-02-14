import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllTestPlans,
  getTestPlan as getSingleTestPlan,
  createTestPlan,
  updateTestPlan as patchTestPlan,
  deleteTestPlans,
  UpdateTestPlanBody,
  createTestPlanBody,
} from "@/services/db/fahrschule/testPlanner.js";
import { Prisma, PrismaClient } from "@prisma/client";
import { ExamStatus } from "@/services/Types/index.js";
import { capitalize } from "@/utils/capitalize.js";
import { checkStudentExist } from "@/services/db/fahrschule/students.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";
import { NotFoundError, BadRequestError } from "@/middleware/appError.js";
import {
  checkExamEligibility,
  ExamEligibilityResult,
} from "@/services/db/fahrschule/licenseValidationService.js";

const prisma = new PrismaClient();

// @desc        Get test plans
// route        GET api/v1/test_plans
// @access      Private
const getTestPlans: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const record = await getAllTestPlans();
    res.status(200).json({
      success: true,
      message: rm.testPlan.testPlansRetrieved(),
      data: record,
    });
  } catch (error) {
    next(error);
  }
});

// @desc        Get test plans
// route        GET api/v1/test_plans/:id
// @access      Private
const getTestPlan: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);
    const { id } = req.params;

    if (!id) {
      throw new BadRequestError("ID is required");
    }

    const record = await getSingleTestPlan(id);
    res.status(200).json({
      success: true,
      message: rm.testPlan.retrieved(),
      data: record,
    });
  } catch (error) {
    next(error);
  }
});

interface IQuery {
  type?: string;
  id?: string;
  student_id?: string;
  include_eligibility?: string;
}

// Response type for available test plans with eligibility
interface AvailableTestPlanWithEligibility {
  id: string;
  type: string;
  date: string;
  seats_available: number;
  seats_booked: number;
  classes: Array<{ id: string; name: string }>;
  eligibility?: {
    [classId: string]: ExamEligibilityResult;
  };
}

// @desc        Get available test that can be booked.
// route        GET api/v1/test-plans/available-plans
// @access      Private
const getAvailableTestPlans: RequestHandler<{}, any, {}, IQuery> = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      const { student_id, type, id, include_eligibility } = req.query;
      const shouldIncludeEligibility = include_eligibility === "true";

      // Validate student_id if provided
      let student = null;
      if (student_id) {
        const studentExists = await checkStudentExist({ id: student_id });
        if (!studentExists) {
          throw new NotFoundError(rm.student.notFound());
        }
        student = await prisma.student.findUnique({
          where: { id: student_id },
          select: { id: true, classes: true, tuvs: true },
        });
      }

      // Build where clause
      const whereClause: Prisma.TestPlannerWhereInput = {
        deleted_at: null,
        archived_at: null,
        status: { in: [ExamStatus.SCHEDULED, ExamStatus.POSTPONED] },
        seats_booked: { lt: prisma.testPlanner.fields.seats_available },
        date: { gte: new Date().toISOString().split("T")[0] },
      };

      // Add student-specific filters if student exists
      if (student) {
        // Filter TestPlanners that have at least one class in student's classes
        whereClause.classes = {
          some: {
            id: { in: student.classes.map(x => x.id) },
          },
        };
        // Filter TestPlanners that have test_center_id in student's tuvs
        whereClause.test_center_id = { in: student.tuvs.map(x => x.id) };
      }

      // Add optional filters
      if (type) {
        whereClause.type = capitalize(type);
      }
      if (id) {
        whereClause.id = id;
      }

      // Fetch available tests, including classes for further filtering if needed
      const availableTests = await prisma.testPlanner.findMany({
        where: whereClause,
        include: { classes: true },
      });

      // Return only tests that are available for booking
      const filteredTests = availableTests.filter(x => x.seats_available > x.seats_booked);

      // If student_id is provided and eligibility check requested, include eligibility info
      if (student && shouldIncludeEligibility) {
        const testsWithEligibility: AvailableTestPlanWithEligibility[] = await Promise.all(
          filteredTests.map(async test => {
            const eligibilityByClass: { [classId: string]: ExamEligibilityResult } = {};

            // Check eligibility for each class in the test plan that matches student's classes
            const studentClassIds = student.classes.map(c => c.id);
            const matchingClasses = test.classes.filter(c => studentClassIds.includes(c.id));

            for (const licenseClass of matchingClasses) {
              const examType = test.type.toUpperCase() as "THEORY" | "PRACTICAL";
              const eligibility = await checkExamEligibility(
                student.id,
                licenseClass.id,
                examType,
                language
              );
              eligibilityByClass[licenseClass.id] = eligibility;
            }

            return {
              ...test,
              eligibility: eligibilityByClass,
            } as AvailableTestPlanWithEligibility;
          })
        );

        res.status(200).json({
          success: true,
          message: rm.testPlan.availablePlansRetrieved(),
          data: testsWithEligibility,
        });
        return;
      }

      res.status(200).json({
        success: true,
        message: rm.testPlan.availablePlansRetrieved(),
        data: filteredTests,
      });
    } catch (error) {
      next(error);
    }
  }
);

// @desc        create Plan
// route        POST api/test_plan
// @access      Public

const registerTestPlan: RequestHandler<{ id: string }, {}, createTestPlanBody> = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      const payload = req.body;

      // Create plan with data
      const newTestPlan = await createTestPlan(payload);

      res.status(201).json({
        success: true,
        message: rm.testPlan.created(),
        data: newTestPlan,
      });
    } catch (error) {
      next(error);
    }
  }
);

// @desc        UPDATE test plan
// route        PATCH api/test_plans/test_plan
// @access      private
const updateTestPlan: RequestHandler<{ id: string }, {}, UpdateTestPlanBody> = asyncHandler(
  async (req, res, next) => {
    try {
      const language = getLanguageFromReq(req);
      const rm = createResponseMessages(language);
      const id = req.params.id;

      const plan = await patchTestPlan(id, req.body);

      res.status(200).json({
        success: true,
        message: rm.testPlan.updated(),
        data: plan,
      });
    } catch (error) {
      next(error);
    }
  }
);

// @desc        Delete plan/s. Ids must be sent in array
// route        DELETE api/test_plans
// @access      Public
const deleteTestPlan: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const idsArray: string[] = req.body.ids;

    // Delete Record
    const deletedRecord = await deleteTestPlans(idsArray);

    res.status(200).json({
      success: true,
      message: idsArray.length > 1 ? rm.testPlan.testPlansDeleted() : rm.testPlan.deleted(),
      data: deletedRecord,
    });
  } catch (error) {
    next(error);
  }
});

export {
  registerTestPlan,
  updateTestPlan,
  deleteTestPlan,
  getTestPlans,
  getTestPlan,
  getAvailableTestPlans,
};
