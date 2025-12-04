import { RequestHandler } from "express";
import asyncHandler from "express-async-handler";
import {
  getAllLessonTemplates,
  getLessonTemplate,
  createLessonTemplate,
  updateLessonTemplate,
  deleteLessonTemplate,
} from "@/services/db/fahrschule/lessonTemplateService.js";
import { getLanguageFromReq, createResponseMessages } from "@/utils/response-translation-helper.js";

// @desc    Get all lesson templates
// @route   GET /api/v1/fahrschule/lesson-templates
// @access  Private
const getLessonTemplatesController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const query = {
      branch_id: req.query.branch_id as string | undefined,
      search: req.query.search as string | undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
      offset: req.query.offset ? Number(req.query.offset) : undefined,
      user_id: req.query.user_id as string | undefined,
    };

    const result = await getAllLessonTemplates(query);
    res.status(200).json({
      success: true,
      message: rm.lessonTemplate.templatesRetrieved(),
      data: result.templates,
      pagination: {
        total: result.total,
        limit: result.limit,
        offset: result.offset,
      },
    });
  } catch (error) {
    next(error);
  }
});

// @desc    Get single lesson template
// @route   GET /api/v1/fahrschule/lesson-templates/:id
// @access  Private
const getLessonTemplateController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { id } = req.params;
    const template = await getLessonTemplate(id);
    res.status(200).json({
      success: true,
      message: rm.lessonTemplate.templateRetrieved(),
      data: template,
    });
  } catch (error) {
    next(error);
  }
});

// @desc    Create lesson template
// @route   POST /api/v1/fahrschule/lesson-templates
// @access  Private
const createLessonTemplateController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    // Get user_id from authenticated user (assuming req.user or req.account)
    const user_id = (req as any).user?.id || (req as any).account?.user_id;
    if (!user_id) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    const template = await createLessonTemplate({
      ...req.body,
      user_id,
    });

    res.status(201).json({
      success: true,
      message: rm.lessonTemplate.templateCreated(),
      data: template,
    });
  } catch (error) {
    next(error);
  }
});

// @desc    Update lesson template
// @route   PATCH /api/v1/fahrschule/lesson-templates/:id
// @access  Private
const updateLessonTemplateController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { id } = req.params;
    const template = await updateLessonTemplate(id, req.body);

    res.status(200).json({
      success: true,
      message: rm.lessonTemplate.templateUpdated(),
      data: template,
    });
  } catch (error) {
    next(error);
  }
});

// @desc    Delete lesson template
// @route   DELETE /api/v1/fahrschule/lesson-templates/:id
// @access  Private
const deleteLessonTemplateController: RequestHandler = asyncHandler(async (req, res, next) => {
  try {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { id } = req.params;
    const result = await deleteLessonTemplate(id);

    res.status(200).json({
      success: true,
      message: rm.lessonTemplate.templateDeleted(),
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

export {
  getLessonTemplatesController,
  getLessonTemplateController,
  createLessonTemplateController,
  updateLessonTemplateController,
  deleteLessonTemplateController,
};
