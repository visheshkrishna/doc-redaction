import type { Match } from "../detectSensitive";
import { SensitiveType } from "../detectSensitive";

// tracks a specific sensitive finding and how many times it appeared
export interface GroupedItem {
  value: string;
  count: number;
}

// aggregates all findings of a specific type (e.g., all Phone Numbers)
export interface CategorySummary {
  type: SensitiveType;
  totalCount: number;
  items: GroupedItem[];
}

// takes a flat list of document 'hits' and organizes them into categorized buckets
// it also handles deduplication so that the UI remains clean and scannable
export function groupMatchesByCategory(
  matches: Match[]
): Map<SensitiveType, CategorySummary> {
  const categoryMap = new Map<SensitiveType, CategorySummary>();

  //
  const categories = [
    SensitiveType.EMAIL,
    SensitiveType.PHONE,
    SensitiveType.SSN,
    SensitiveType.SSN_LAST4,
  ];

  categories.forEach((type) => {
    categoryMap.set(type, {
      type,
      totalCount: 0,
      items: [],
    });
  });

  // Intermediate storage to count occurrences using a composite key (type + normalized value) to catch duplicates across different casings
  const itemCounts = new Map<string, { type: SensitiveType; raw: string; count: number }>();

  for (const match of matches) {
    // Normalizing the key to lowercase and keeping the 'raw' version for the actual display
    const key = `${match.type}:${match.normalized.toLowerCase()}`;
    const existing = itemCounts.get(key);

    if (existing) {
      existing.count += 1;
    } else {
      itemCounts.set(key, {
        type: match.type,
        raw: match.raw,
        count: 1,
      });
    }
  }

  // transform our counting map back into the structured category buckets
  for (const [, data] of itemCounts.entries()) {
    const category = categoryMap.get(data.type);
    if (!category) continue;

    category.items.push({
      value: data.raw,
      count: data.count,
    });
    category.totalCount += data.count;
  }

  // sort the list in each card so the most frequent findings appear at the top
  categoryMap.forEach((category) => {
    category.items.sort((a, b) => {
      if (b.count !== a.count) {
        return b.count - a.count;
      }
      return a.value.localeCompare(b.value);
    });
  });

  return categoryMap;
}

// converts internal enums into user-friendly labels for the dashboard UI
export function getCategoryLabel(type: SensitiveType): string {
  switch (type) {
    case SensitiveType.EMAIL:     return "Emails";
    case SensitiveType.PHONE:     return "Phone Numbers";
    case SensitiveType.SSN:       return "SSNs";
    case SensitiveType.SSN_LAST4: return "SSN (Last 4)";
    default:                      return type;
  }
}