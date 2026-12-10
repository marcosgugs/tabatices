import { storeConfig } from '@/config/store'
import { normalizeText } from '@/composables/useTextSearch'
import type { DeliveryAddress } from '@/composables/useDeliveryLookup'
import type { ShippingOption } from '@/types/cart'

const eligibleCities = storeConfig.pickup.eligibleCities.map(normalizeText)

export const pickupOption: ShippingOption = {
  id: 'retirada',
  carrier: 'Retirada',
  service: storeConfig.pickup.location,
  price: 0,
  deliveryDays: null,
}

export function isPickup(shipping: ShippingOption): boolean {
  return shipping.id === pickupOption.id
}

export function isPickupAvailable(address: DeliveryAddress): boolean {
  return address.state === storeConfig.pickup.state && eligibleCities.includes(normalizeText(address.city))
}

export function describePickupLocation(): string {
  return `${storeConfig.pickup.location} - ${storeConfig.pickup.city}`
}
