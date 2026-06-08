import { BollaExtraction } from "../../types";
import { GeminiExtractionProvider } from "./gemini";

export interface ExtractionProvider {
  extract(imageBase64: string, mimeType: string): Promise<BollaExtraction>;
}

// Configured mapping selector helper
export function getExtractionProvider(providerName?: string): ExtractionProvider {
  // We dynamically initialize options to safeguard against cyclic dependencies or runtime load orders
  const active = providerName || process.env.EXTRACTION_PROVIDER || "gemini";
  
  if (active === "gemini") {
    return new GeminiExtractionProvider();
  }
  
  // High extensibility - fallback / custom options
  throw new Error(`Unsupported EXTRACTION_PROVIDER requested: '${active}'`);
}
