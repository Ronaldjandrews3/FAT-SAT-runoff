import type { PunchCategory, PunchStatus, Responsible, Severity } from './types'

export const SEVERITY_TEXT: Record<Severity, string> = {
  A: 'Must be fixed before the cell ships (FAT) or is accepted (SAT). Safety issues are always A.',
  B: 'Fix before SAT or within the agreed period. Does not block shipment.',
  C: 'Minor or cosmetic. Fix when convenient.',
}

export const CATEGORIES: PunchCategory[] = ['Safety', 'Mechanical', 'Electrical', 'Controls', 'Robot', 'Performance', 'Documentation', 'Other']
export const RESPONSIBLE: Responsible[] = ['Integrator', 'Customer', 'Vendor']
export const STATUS_LABEL: Record<PunchStatus, string> = { open: 'Open', 'in-progress': 'In progress', verify: 'Ready to verify', closed: 'Closed' }
