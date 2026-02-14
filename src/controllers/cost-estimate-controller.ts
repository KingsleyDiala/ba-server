import expressAsyncHandler from "express-async-handler";
import { Request, Response } from "express";
import {
  createCostEstimate,
  getCostEstimate,
  listCostEstimates,
  updateCostEstimate,
  deleteCostEstimate,
  generateCostEstimatePdf,
  getCostEstimatePdfUrl,
  markCostEstimateAsSent,
  getConversionData,
  CostEstimateFilters,
  CostEstimateListOptions,
} from "../services/db/fahrschule/cost-estimate-service.js";
import { sendCostEstimateEmail } from "../services/email/cost-estimate-email-service.js";
import {
  getLanguageFromReq,
  createResponseMessages,
} from "../utils/response-translation-helper.js";
import { BadRequestError } from "../middleware/appError.js";

// =============================================================================
// Cost Estimate Controllers
// =============================================================================

/**
 * Get all cost estimates with pagination and filtering
 */
export const getCostEstimates = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { status, type, student_id, search, from_date, to_date, page, limit, sortBy, sortOrder } =
    req.query;

  const filters: CostEstimateFilters = {
    status: status as any,
    type: type as any,
    student_id: student_id as string,
    search: search as string,
    from_date: from_date ? new Date(from_date as string) : undefined,
    to_date: to_date ? new Date(to_date as string) : undefined,
  };

  const options: CostEstimateListOptions = {
    filters,
    page: page ? parseInt(page as string, 10) : 1,
    limit: limit ? Math.min(parseInt(limit as string, 10), 100) : 20,
    sortBy: sortBy as any,
    sortOrder: sortOrder as any,
  };

  const result = await listCostEstimates(options);

  res.status(200).json({
    success: true,
    message: rm.costEstimate.costEstimatesRetrieved(),
    data: result.data,
    pagination: {
      total: result.total,
      page: result.page,
      limit: result.limit,
      totalPages: result.totalPages,
    },
  });
});

/**
 * Get a single cost estimate by ID
 */
export const getCostEstimateById = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { id } = req.params;
  const costEstimate = await getCostEstimate(id, language);

  res.status(200).json({
    success: true,
    message: rm.costEstimate.costEstimateRetrieved(),
    data: costEstimate,
  });
});

/**
 * Create a new cost estimate
 */
export const createNewCostEstimate = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  // Get the account ID from the authenticated user
  const accountId = (req as any).account?.id;

  const costEstimate = await createCostEstimate(req.body, accountId, language);

  res.status(201).json({
    success: true,
    message: rm.costEstimate.costEstimateCreated(),
    data: costEstimate,
  });
});

/**
 * Update an existing cost estimate
 */
export const updateExistingCostEstimate = expressAsyncHandler(
  async (req: Request, res: Response) => {
    const language = getLanguageFromReq(req);
    const rm = createResponseMessages(language);

    const { id } = req.params;
    const costEstimate = await updateCostEstimate(id, req.body, language);

    res.status(200).json({
      success: true,
      message: rm.costEstimate.costEstimateUpdated(),
      data: costEstimate,
    });
  }
);

/**
 * Delete a cost estimate
 */
export const deleteCostEstimateById = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { id } = req.params;
  await deleteCostEstimate(id, language);

  res.status(200).json({
    success: true,
    message: rm.costEstimate.costEstimateDeleted(),
  });
});

/**
 * Generate PDF for a cost estimate
 */
export const generatePdf = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { id } = req.params;
  const result = await generateCostEstimatePdf(id, language);

  res.status(200).json({
    success: true,
    message: rm.costEstimate.pdfGenerated(),
    data: {
      url: result.url,
      file_id: result.file_id,
    },
  });
});

/**
 * Get PDF URL for a cost estimate
 */
export const getPdf = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { id } = req.params;
  const url = await getCostEstimatePdfUrl(id, language);

  res.status(200).json({
    success: true,
    message: rm.costEstimate.pdfRetrieved(),
    data: { url },
  });
});

/**
 * Send cost estimate via email
 */
export const sendByEmail = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { id } = req.params;
  const { email, message } = req.body;

  if (!email) {
    throw new BadRequestError(rm.error.costEstimate.emailRequired());
  }

  // Get the cost estimate
  const costEstimate = await getCostEstimate(id, language);

  // Generate PDF if not exists
  let pdfUrl: string;
  if (costEstimate.pdf_file_id) {
    pdfUrl = await getCostEstimatePdfUrl(id, language);
  } else {
    const pdfResult = await generateCostEstimatePdf(id, language);
    pdfUrl = pdfResult.url;
  }

  // Send email
  await sendCostEstimateEmail({
    toEmail: email,
    recipientName: costEstimate.recipient_name,
    estimateNumber: costEstimate.estimate_number_formatted || String(costEstimate.estimate_number),
    totalAmount: costEstimate.total_amount.toString(),
    className: (costEstimate as any).class?.name || "",
    validUntil: costEstimate.valid_until,
    pdfUrl,
    customMessage: message,
  });

  // Mark as sent
  await markCostEstimateAsSent(id, email, language);

  res.status(200).json({
    success: true,
    message: rm.costEstimate.emailSent(),
  });
});

/**
 * Get conversion data for creating a student from cost estimate
 */
export const getConversion = expressAsyncHandler(async (req: Request, res: Response) => {
  const language = getLanguageFromReq(req);
  const rm = createResponseMessages(language);

  const { id } = req.params;
  const data = await getConversionData(id, language);

  res.status(200).json({
    success: true,
    message: rm.costEstimate.conversionDataRetrieved(),
    data,
  });
});
