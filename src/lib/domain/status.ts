/** Availability, data-status and personal-status vocabularies with display metadata. */

export const AVAILABILITY = {
  not_yet_open: { label: "Registration not yet open", tone: "sky", schedulable: true, warn: false },
  open: { label: "Registration open", tone: "emerald", schedulable: true, warn: false },
  limited: { label: "Limited availability", tone: "amber", schedulable: true, warn: false },
  waitlist: { label: "Waitlist available", tone: "orange", schedulable: false, warn: true },
  sold_out: { label: "Sold out", tone: "rose", schedulable: false, warn: true },
  closed: { label: "Registration closed", tone: "slate", schedulable: false, warn: true },
  cancelled: { label: "Cancelled", tone: "rose", schedulable: false, warn: true },
  unknown: { label: "Availability unknown", tone: "zinc", schedulable: true, warn: true },
} as const;

export type Availability = keyof typeof AVAILABILITY;

/** AV-3: excluded from newly generated schedules. Waitlist is offered as an alternative, never as a placement. */
export const EXCLUDED_FROM_NEW_PLANS: Availability[] = ["sold_out", "closed", "cancelled", "waitlist"];

export const DATA_STATUS = {
  verified: {
    label: "Verified",
    description: "Current season, confirmed from an official source within the freshness window.",
    tone: "emerald",
  },
  unverified: {
    label: "Unverified",
    description: "Extracted but not yet confirmed, incomplete, or its verification has expired.",
    tone: "amber",
  },
  historical: {
    label: "Historical",
    description: "From a previous season. Shown for reference only and never scheduled.",
    tone: "slate",
  },
  demo: {
    label: "Demo data",
    description: "Fictional demonstration listing. Not a real course offering.",
    tone: "violet",
  },
} as const;

export type DataStatus = keyof typeof DATA_STATUS;

export const PERSONAL_STATUS = {
  interested: { label: "Interested", tone: "sky" },
  planned: { label: "Planned", tone: "indigo" },
  registered: { label: "Registered", tone: "emerald" },
  waitlisted: { label: "Waitlisted", tone: "orange" },
  not_interested: { label: "Not interested", tone: "zinc" },
} as const;

export type PersonalStatus = keyof typeof PERSONAL_STATUS;

export const BLOCK_KINDS = {
  vacation: "Family vacation",
  travel: "Travelling abroad",
  grandparents: "Visiting grandparents",
  personal: "Personal commitment",
  childcare_arranged: "Childcare already arranged",
  no_activities: "No activities wanted",
} as const;

export type BlockKind = keyof typeof BLOCK_KINDS;
