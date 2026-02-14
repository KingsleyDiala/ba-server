/**
 * Opening Hours Utility Functions
 * Shared utilities for building opening hours from company settings
 */

/**
 * Input type for opening hours settings
 */
export interface OpeningHoursSettings {
  monday_is_open?: boolean | null;
  monday_open_time?: string | null;
  monday_close_time?: string | null;
  tuesday_is_open?: boolean | null;
  tuesday_open_time?: string | null;
  tuesday_close_time?: string | null;
  wednesday_is_open?: boolean | null;
  wednesday_open_time?: string | null;
  wednesday_close_time?: string | null;
  thursday_is_open?: boolean | null;
  thursday_open_time?: string | null;
  thursday_close_time?: string | null;
  friday_is_open?: boolean | null;
  friday_open_time?: string | null;
  friday_close_time?: string | null;
  saturday_is_open?: boolean | null;
  saturday_open_time?: string | null;
  saturday_close_time?: string | null;
  sunday_is_open?: boolean | null;
  sunday_open_time?: string | null;
  sunday_close_time?: string | null;
}

/**
 * Output type for opening hours
 */
export interface OpeningHours {
  has_hours: boolean;
  compact: string;
  monday: string | null;
  tuesday: string | null;
  wednesday: string | null;
  thursday: string | null;
  friday: string | null;
  saturday: string | null;
  sunday: string | null;
}

/**
 * Format day opening hours
 */
function formatDayHours(
  isOpen: boolean | null | undefined,
  openTime: string | null | undefined,
  closeTime: string | null | undefined
): string | null {
  if (!isOpen) {
    return null;
  }
  if (!openTime || !closeTime) {
    return null;
  }
  return `${openTime} - ${closeTime}`;
}

/**
 * Build opening hours object from company settings
 */
export function buildOpeningHours(settings: OpeningHoursSettings): OpeningHours {
  const monday = formatDayHours(
    settings.monday_is_open,
    settings.monday_open_time,
    settings.monday_close_time
  );
  const tuesday = formatDayHours(
    settings.tuesday_is_open,
    settings.tuesday_open_time,
    settings.tuesday_close_time
  );
  const wednesday = formatDayHours(
    settings.wednesday_is_open,
    settings.wednesday_open_time,
    settings.wednesday_close_time
  );
  const thursday = formatDayHours(
    settings.thursday_is_open,
    settings.thursday_open_time,
    settings.thursday_close_time
  );
  const friday = formatDayHours(
    settings.friday_is_open,
    settings.friday_open_time,
    settings.friday_close_time
  );
  const saturday = formatDayHours(
    settings.saturday_is_open,
    settings.saturday_open_time,
    settings.saturday_close_time
  );
  const sunday = formatDayHours(
    settings.sunday_is_open,
    settings.sunday_open_time,
    settings.sunday_close_time
  );

  const hasHours = !!(monday || tuesday || wednesday || thursday || friday || saturday || sunday);

  // Build compact format: group consecutive days with same hours (e.g., "Mo-Fr: 09:00-17:00 | Sa: 09:00-13:00")
  const days = [
    { abbr: "Mo", hours: monday },
    { abbr: "Di", hours: tuesday },
    { abbr: "Mi", hours: wednesday },
    { abbr: "Do", hours: thursday },
    { abbr: "Fr", hours: friday },
    { abbr: "Sa", hours: saturday },
    { abbr: "So", hours: sunday },
  ].filter(d => d.hours !== null);

  const groups: { days: string[]; hours: string }[] = [];
  days.forEach(d => {
    const lastGroup = groups[groups.length - 1];
    if (lastGroup && lastGroup.hours === d.hours) {
      lastGroup.days.push(d.abbr);
    } else {
      groups.push({ days: [d.abbr], hours: d.hours! });
    }
  });

  const compact = groups
    .map(g => {
      const dayRange = g.days.length > 1 ? `${g.days[0]}-${g.days[g.days.length - 1]}` : g.days[0];
      return `${dayRange}: ${g.hours}`;
    })
    .join(" | ");

  return {
    has_hours: hasHours,
    compact,
    monday,
    tuesday,
    wednesday,
    thursday,
    friday,
    saturday,
    sunday,
  };
}
