import { TFunction } from "i18next";

declare global {
  namespace Express {
    interface Request {
      t: TFunction;
      language?: string;
      lng?: string;
      getLanguage(): string;
      translateError(key: string, options?: any): string;
      translateValidation(key: string, options?: any): string;
      translateSuccess(key: string, options?: any): string;
    }
  }
}

export {};
