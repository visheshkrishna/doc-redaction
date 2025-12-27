import type { Finding } from "../../detectSensitive";
import { SensitiveType } from "../../detectSensitive";

type RedactionResult = {
  replacements: number;
};

function markerFor(type: SensitiveType) {
  switch (type) {
    case SensitiveType.EMAIL:
      return "[REDACTED EMAIL]";
    case SensitiveType.PHONE:
      return "[REDACTED PHONE]";
    case SensitiveType.SSN:
      return "[REDACTED SSN]";
    case SensitiveType.SSN_LAST4:
      return "[REDACTED SSN LAST4]";
    default:
      return "[REDACTED]";
  }
}

export async function applyRedactions(findings: Finding[]): Promise<RedactionResult> {
  if (findings.length === 0) return { replacements: 0 };

  return Word.run(async (context) => {
    let replacements = 0;

    // main story/body
    const body = context.document.body;

    // redacting longer strings first to reduce partial exposure
    const expanded: Array<{ type: SensitiveType; value: string }> = [];
    for (const f of findings) {
      for (const v of f.rawVariants) expanded.push({ type: f.type, value: v });
    }
    expanded.sort((a, b) => b.value.length - a.value.length);

    for (const item of expanded) {
      const needle = item.value;
      if (!needle || needle.trim().length === 0) continue;

      // search exact text
      const results = body.search(needle, { matchCase: false, matchWholeWord: false });
      results.load("items");
      await context.sync();

      if (results.items.length === 0) continue;

      const replacement = markerFor(item.type);
    
      // replace the text
      for (const r of results.items) {
        r.insertText(replacement, Word.InsertLocation.replace);
        replacements += 1;
      }
      await context.sync();
    }

    return { replacements };
  });
}
