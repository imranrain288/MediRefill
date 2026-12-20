import { Pharmacy, type IPharmacy } from '@/models/Pharmacy';

/**
 * Resolves the pharmacy managed by the authenticated pharmacy_owner or pharmacy_staff user.
 */
export async function getManagedPharmacy(userId: string): Promise<IPharmacy | null> {
  return Pharmacy.findOne({
    $or: [{ ownerUserId: userId }, { staffUserIds: userId }],
  });
}
