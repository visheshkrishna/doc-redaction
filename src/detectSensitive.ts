// The types of sensitive data we support
export enum SensitiveType {
    EMAIL = "EMAIL",
    PHONE = "PHONE",
    SSN = "SSN",
    SSN_LAST4 = "SSN_LAST4",
  }
  
  // single raw match found in text
  export type Match = {
    type: SensitiveType;
  
    // exact substring as it appears in the document
    raw: string;
  
    // indices in the scanned text
    start: number;
    end: number;
  
    // normalized value for grouping / de-duping
    normalized: string;
  };
  
  // grouped result for UI + apply phase
  export type Finding = {
    type: SensitiveType;
    normalized: string;
    // number of times this appeared
    count: number;
    rawVariants: string[];
  };
  
  // detect raw sensitive matches in text
  export function detectSensitive(text: string): Match[] {
    const matches: Match[] = [];
  
    // email
    const emailRegex = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
    for (const m of text.matchAll(emailRegex)) {
      const raw = m[0];
      const start = m.index ?? -1;
      if (start < 0) continue;
  
      const end = start + raw.length;
      matches.push({
        type: SensitiveType.EMAIL,
        raw,
        start,
        end,
        normalized: raw.toLowerCase(),
      });
    }
  
    // ssn (full): 123-45-6789 OR 123456789 OR 123 45 6789
    const ssnFullRegex = /\b\d{3}[- ]?\d{2}[- ]?\d{4}\b/g;
    for (const m of text.matchAll(ssnFullRegex)) {
      const raw = m[0];
      const start = m.index ?? -1;
      if (start < 0) continue;
  
      const end = start + raw.length;
      matches.push({
        type: SensitiveType.SSN,
        raw,
        start,
        end,
        normalized: raw.replace(/\D/g, ""),
      });
    }
  
    // ssn last-4 (context-based)
    const last4Regex = /\b(\d{4})\b/g;
  
    const ssnContextRegex =
      /\b(ssn|social\s+security|social\s+security\s+number)\b/i;
  
    const last4ContextRegex =
      /\b(last\s*4|last\s*four|ending\s+in|ends?\s+in|last\s+four\s+digits|last\s+4\s+digits)\b/i;
  
    const SSN_LAST4_WINDOW = 100;
  
    for (const m of text.matchAll(last4Regex)) {
      const rawDigits = m[1];
      const start = m.index ?? -1;
      if (start < 0) continue;
      const end = start + rawDigits.length;
  
      const left = Math.max(0, start - SSN_LAST4_WINDOW);
      const right = Math.min(text.length, end + SSN_LAST4_WINDOW);
      const context = text.slice(left, right);
  
      if (!ssnContextRegex.test(context)) continue;
      if (!last4ContextRegex.test(context)) continue;
  
      // Avoid matching inside a longer digit run
      const charBefore = start > 0 ? text[start - 1] : "";
      const charAfter = end < text.length ? text[end] : "";
      if (/\d/.test(charBefore) || /\d/.test(charAfter)) continue;
  
      matches.push({
        type: SensitiveType.SSN_LAST4,
        raw: rawDigits,
        start,
        end,
        normalized: rawDigits,
      });
    }
  
    // phone (two-pass: formatted + digits-only)
    const phoneContextWords =
      /\b(phone|tel|telephone|mobile|cell|call|contact|number|#)\b/i;
  
    const PHONE_CONTEXT_WINDOW = 50;
  
    // pass 1: formatted phones (has separators/parentheses/+)
    // regex to handle more formats
    const phoneFormattedPatterns = [
      // US format with parentheses: (555) 123-4567, (555)123-4567
      /\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g,
      // International with +: +1 555 123 4567, +44 20 1234 5678
      /\+\d{1,3}[\s.-]?\d{1,4}[\s.-]?\d{1,4}[\s.-]?\d{1,9}\b/g,
      // Various separators: 555-123-4567, 555.123.4567, 555 123 4567
      /\b\d{3}[\s.-]\d{3}[\s.-]\d{4}\b/g,
      // Extended format: 1-555-123-4567
      /\b1[\s.-]?\d{3}[\s.-]?\d{3}[\s.-]?\d{4}\b/g,
    ];
  
    for (const pattern of phoneFormattedPatterns) {
      for (const m of text.matchAll(pattern)) {
        const raw = m[0];
        const start = m.index ?? -1;
        if (start < 0) continue;
        const end = start + raw.length;
  
        const digits = raw.replace(/\D/g, "");
        const hasPlus = raw.trim().startsWith("+");
  
        // skip if too short or too long
        if (digits.length < 10 || digits.length > 15) continue;
  
        // For US numbers without +, validate format
        if (!hasPlus) {
          // Accept 10-digit US numbers
          // Accept 11-digit if starts with 1 (US country code)
          if (digits.length === 11 && !digits.startsWith("1")) continue;
          if (digits.length > 11) continue;
        }
  
      // reject 4-4-4 pattern (likely credit card)
      const dashParts = raw.split("-").map((s: string) => s.trim()).filter(Boolean);
      if (dashParts.length === 3 && dashParts.every((p: string) => /^\d{4}$/.test(p))) continue;
  
        // reject if it looks like a credit card (but be less aggressive)
        // only reject if it's exactly 13-19 digits AND passes Luhn
        if (digits.length >= 13 && digits.length <= 19 && looksLikeCreditCard(digits)) {
          // additional check: credit cards usually don't have area codes starting with 0 or 1
          // phone numbers often have area codes starting with 2-9
          if (digits.length === 16) {
            // could be either, but if it has separators like phone, prefer phone
            if (!raw.match(/[\s().-]/)) continue;
          } else {
            continue;
          }
        }
  
        matches.push({
          type: SensitiveType.PHONE,
          raw,
          start,
          end,
          normalized: digits,
        });
      }
    }
  
    // pass 2: digits-only phones (no separators)
    // more lenient: check context but also allow if it looks like a phone number
    const phoneDigitsOnlyRegex = /\b\d{10,11}\b/g;
  
    for (const m of text.matchAll(phoneDigitsOnlyRegex)) {
      const raw = m[0]; // digits only
      const start = m.index ?? -1;
      if (start < 0) continue;
      const end = start + raw.length;
  
      const digits = raw;
  
      // must be exactly 10 or 11 digits (already enforced by regex, but double-check)
      if (digits.length !== 10 && digits.length !== 11) continue;
      
      // if 11 digits, must start with 1 (US country code)
      if (digits.length === 11 && !digits.startsWith("1")) continue;
  
      // check for phone-like patterns (area code validation)
      // US area codes don't start with 0 or 1, and first digit must be 2-9
      const areaCode = digits.length === 11 ? digits.substring(1, 4) : digits.substring(0, 3);
      if (!/^[2-9]\d{2}$/.test(areaCode)) continue;
      
      // check exchange code (next 3 digits) - also can't start with 0 or 1
      const exchangeCode = digits.length === 11 ? digits.substring(4, 7) : digits.substring(3, 6);
      if (!/^[2-9]\d{2}$/.test(exchangeCode)) continue;
  
      // check context - but be more lenient
      const left = Math.max(0, start - PHONE_CONTEXT_WINDOW);
      const right = Math.min(text.length, end + PHONE_CONTEXT_WINDOW);
      const around = text.slice(left, right);
      
      // if context words present, definitely a phone
      const hasContext = phoneContextWords.test(around);
      
      // for 10-11 digit numbers that look like valid US phone numbers, accept them
      // (even without context, since the format validation is strong)
      matches.push({
        type: SensitiveType.PHONE,
        raw,
        start,
        end,
        normalized: digits.length === 11 ? digits.substring(1) : digits,
      });
    }
  
    return matches;
  }
  
  // Helper: detect credit-card-like numbers using Luhn
  function looksLikeCreditCard(digits: string): boolean {
    // Typical PAN length
    if (digits.length < 13 || digits.length > 19) return false;
  
    let sum = 0;
    let doubleIt = false;
  
    for (let i = digits.length - 1; i >= 0; i--) {
      let n = digits.charCodeAt(i) - 48; // digit -> number
      if (n < 0 || n > 9) return false;
  
      if (doubleIt) {
        n *= 2;
        if (n > 9) n -= 9;
      }
      sum += n;
      doubleIt = !doubleIt;
    }
  
    return sum % 10 === 0;
  }
  
  // 5) Group raw matches into findings
  export function summarizeMatches(matches: Match[]): Finding[] {
    const map = new Map<string, Finding>();
  
    for (const m of matches) {
      const key = `${m.type}:${m.normalized}`;
      const existing = map.get(key);
  
      if (existing) {
        existing.count += 1;
        if (!existing.rawVariants.includes(m.raw)) {
          existing.rawVariants.push(m.raw);
        }
      } else {
        map.set(key, {
          type: m.type,
          normalized: m.normalized,
          count: 1,
          rawVariants: [m.raw],
        });
      }
    }
  
    return Array.from(map.values());
  }
  