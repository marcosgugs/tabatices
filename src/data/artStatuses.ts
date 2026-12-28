import type { ArtStatus, ArtStatusOption } from '@/types/panel'

export const artStatuses: ArtStatusOption[] = [
  { value: 'awaiting_payment', label: 'Aguardando pagamento', dotClass: 'bg-status-payment' },
  { value: 'in_production', label: 'Em produção', dotClass: 'bg-status-production' },
  { value: 'approved', label: 'Aprovado', dotClass: 'bg-status-delivered' },
  { value: 'rejected', label: 'Recusado', dotClass: 'bg-status-canceled' },
]

export const paidArtStatuses: ArtStatus[] = ['in_production', 'approved', 'rejected']

const nextStatuses: Record<ArtStatus, ArtStatus[]> = {
  awaiting_payment: ['in_production'],
  in_production: ['approved', 'rejected'],
  approved: [],
  rejected: [],
}

export function findArtStatus(status: ArtStatus): ArtStatusOption {
  return artStatuses.find((option) => option.value === status) ?? artStatuses[0]
}

export function findNextArtStatuses(status: ArtStatus): ArtStatusOption[] {
  return nextStatuses[status].map(findArtStatus)
}
