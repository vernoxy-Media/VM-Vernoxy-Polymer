import { RawMaterial, Supplier } from '../types';

/**
 * The active raw materials a supplier supplies: only those set under "Material Names Supplied"
 * in Supplier Management. No supplier, or nothing set on it, means no materials.
 */
export function materialsOfSupplier(materials: RawMaterial[], suppliers: Supplier[], supplierName: string): RawMaterial[] {
  const name = supplierName.trim();
  if (!name) return [];
  const materialIds = suppliers.find((s) => s.name === name)?.materialIds || [];
  return materials.filter((m) => m.status === 'Active' && materialIds.includes(m.id));
}
