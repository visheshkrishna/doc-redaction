import type { Finding } from "../detectSensitive";
import { enableTrackingChanges } from "./word/enableTracking";
import { insertConfidentialHeader } from "./word/confidentialHeader";
import { applyRedactions } from "./word/redactions";

export type RedactRunResult = {
  headerInserted: boolean;
  trackingEnabled: boolean;
  replacements: number;
  warnings: string[];
};

export async function runRedaction(findings: Finding[]): Promise<RedactRunResult> {
  const warnings: string[] = [];
  const supportsWordApi15 = Office.context.requirements.isSetSupported("WordApi", "1.5");

  let trackingEnabled = false;
  let headerInserted = false;
  let replacements = 0;

  if (supportsWordApi15) {
    try {
      trackingEnabled = await enableTrackingChanges();
      if (!trackingEnabled) {
        warnings.push("Tracking Changes is not available in this environment.");
      }
    } catch (err: any) {
      console.warn("Failed to enable tracking changes:", err);
      warnings.push("Tracking Changes could not be enabled (continuing without it).");
      trackingEnabled = false;
    }
  } else {
    warnings.push("Tracking Changes requires WordApi 1.5+ (continuing without it).");
  }

  try {
    await insertConfidentialHeader();
    headerInserted = true;
  } catch (err: any) {
    console.warn("Failed to insert confidential header:", err);
    headerInserted = false;
    warnings.push(
      "Could not insert the confidential header in this Word environment (redactions still applied)."
    );
  }

  try {
    const result = await applyRedactions(findings);
    replacements = result.replacements;
  } catch (err: any) {
    const errorMsg = err?.message || err?.toString() || "Unknown error";
    const debugInfo = err?.debugInfo ? ` Debug: ${JSON.stringify(err.debugInfo)}` : "";
    throw new Error(`Failed to apply redactions: ${errorMsg}${debugInfo}`);
  }

  return { headerInserted, trackingEnabled, replacements, warnings };
}
