import { RequestHandler, ErrorRequestHandler } from "express";

// Handle error if route not found
const notFound: RequestHandler = (req, res, next) => {
  const error = new Error(`Not Found - ${req.originalUrl}`);
  res.status(404);
  next(error);
};

// Handle error if route not found
// @ts-ignore
const errorHandler: ErrorRequestHandler = (err, req, res) => {
  let statusCode: number = res.statusCode === 200 ? 500 : res.statusCode;
  let message: string | number = err.message;

  if (err.code === "02000" && err.name === "no_data") {
    statusCode = 404;
    message = 'Resource not found';
  }

  res.status(statusCode).json({
    message: message,
    stack: process.env.NODE_ENV === 'production' ? null : err.stack
  })
}

export { notFound, errorHandler };