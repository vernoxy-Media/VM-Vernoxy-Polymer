import { UserRole, PermissionMatrix } from '../types';
import { PermissionRegistry } from './permissionRegistry';
import { PERMISSION_MODULES, getPermissionModule } from './permissionCatalog';

export interface ModulePermission {
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDeactivate: boolean;
  canAdjustStock?: boolean;
  canActivateRecipe?: boolean;
}

/**
 * The original, hard-coded rules for the five built-in roles. Kept exactly as they were: they are the
 * default for built-in roles and the fallback whenever no Role Master matrix applies.
 */
export class BuiltInPermissionRules {
  static getRawMaterialPermission(role: UserRole): ModulePermission {
    switch (role) {
      case 'Admin':
      case 'Purchase / Store User':
        return {
          canView: true,
          canCreate: true,
          canEdit: true,
          canDeactivate: true,
          canAdjustStock: true
        };
      case 'Production Manager':
        return {
          canView: true,
          canCreate: false,
          canEdit: false,
          canDeactivate: false,
          canAdjustStock: false // View only; issuing to a batch is governed by the Batch permission
        };
      case 'Sales User':
        return {
          canView: true, // stock view only
          canCreate: false,
          canEdit: false,
          canDeactivate: false,
          canAdjustStock: false
        };
      case 'Dispatch Team':
        return {
          canView: false,
          canCreate: false,
          canEdit: false,
          canDeactivate: false,
          canAdjustStock: false
        };
      default:
        return { canView: false, canCreate: false, canEdit: false, canDeactivate: false };
    }
  }

  static getGradePermission(role: UserRole): ModulePermission {
    switch (role) {
      case 'Admin':
        return {
          canView: true,
          canCreate: true,
          canEdit: true,
          canDeactivate: true
        };
      case 'Purchase / Store User':
      case 'Production Manager':
      case 'Sales User':
      case 'Dispatch Team':
        return {
          canView: true,
          canCreate: false,
          canEdit: false,
          canDeactivate: false
        };
      default:
        return { canView: false, canCreate: false, canEdit: false, canDeactivate: false };
    }
  }

  static getRecipePermission(role: UserRole): ModulePermission {
    switch (role) {
      case 'Admin':
        return {
          canView: true,
          canCreate: true,
          canEdit: true,
          canDeactivate: true,
          canActivateRecipe: true
        };
      case 'Production Manager':
        return {
          canView: true,
          canCreate: true,
          canEdit: true, // creates new version
          canDeactivate: false,
          canActivateRecipe: false // Admin activates (open point #6 default)
        };
      case 'Purchase / Store User':
        return {
          canView: true,
          canCreate: false,
          canEdit: false,
          canDeactivate: false,
          canActivateRecipe: false
        };
      case 'Sales User':
      case 'Dispatch Team':
        return {
          canView: false,
          canCreate: false,
          canEdit: false,
          canDeactivate: false,
          canActivateRecipe: false
        };
      default:
        return { canView: false, canCreate: false, canEdit: false, canDeactivate: false };
    }
  }

  static getSupplierPermission(role: UserRole): ModulePermission {
    switch (role) {
      case 'Admin':
      case 'Purchase / Store User':
        return {
          canView: true,
          canCreate: true,
          canEdit: true,
          canDeactivate: true
        };
      case 'Production Manager':
        return {
          canView: true,
          canCreate: false,
          canEdit: false,
          canDeactivate: false
        };
      case 'Sales User':
      case 'Dispatch Team':
      default:
        // No access (BRD Doc 2 Section 1.5)
        return { canView: false, canCreate: false, canEdit: false, canDeactivate: false };
    }
  }

  static getCustomerPermission(role: UserRole): ModulePermission {
    switch (role) {
      case 'Admin':
      case 'Sales User':
        return {
          canView: true,
          canCreate: true,
          canEdit: true,
          canDeactivate: true
        };
      case 'Production Manager':
      case 'Dispatch Team':
        return {
          canView: true,
          canCreate: false,
          canEdit: false,
          canDeactivate: false
        };
      case 'Purchase / Store User':
      default:
        // No access (BRD Doc2 Section 1.5)
        return { canView: false, canCreate: false, canEdit: false, canDeactivate: false };
    }
  }

  static getEnquiryPermission(role: UserRole): ModulePermission {
    switch (role) {
      case 'Admin':
      case 'Sales User':
        return {
          canView: true,
          canCreate: true,
          canEdit: true,
          canDeactivate: false // Enquiries are never deleted
        };
      case 'Production Manager':
        return {
          canView: true,
          canCreate: false,
          canEdit: false,
          canDeactivate: false
        };
      case 'Purchase / Store User':
      case 'Dispatch Team':
      default:
        // No access (BRD Doc2 Section 1.5)
        return { canView: false, canCreate: false, canEdit: false, canDeactivate: false };
    }
  }

  static getSalesOrderPermission(role: UserRole): ModulePermission & {
    canCancel: boolean;
    canClose: boolean;
    canCreateBatch: boolean;
    canCreateDispatch: boolean;
  } {
    switch (role) {
      case 'Admin':
        return {
          canView: true,
          canCreate: true,
          canEdit: true,
          canDeactivate: false,
          canCancel: true,
          canClose: true,
          canCreateBatch: true,
          canCreateDispatch: true
        };
      case 'Sales User':
        return {
          canView: true,
          canCreate: true,
          canEdit: true,
          canDeactivate: false,
          canCancel: true,
          canClose: true,
          canCreateBatch: false,
          canCreateDispatch: false
        };
      case 'Production Manager':
        return {
          canView: true,
          canCreate: false,
          canEdit: false,
          canDeactivate: false,
          canCancel: false,
          canClose: false,
          canCreateBatch: true, // can create batches
          canCreateDispatch: false
        };
      case 'Dispatch Team':
        return {
          canView: true,
          canCreate: false,
          canEdit: false,
          canDeactivate: false,
          canCancel: false,
          canClose: false,
          canCreateBatch: false,
          canCreateDispatch: true // can create dispatch
        };
      case 'Purchase / Store User':
      default:
        // No access (BRD Doc2 Section 1.5)
        return {
          canView: false,
          canCreate: false,
          canEdit: false,
          canDeactivate: false,
          canCancel: false,
          canClose: false,
          canCreateBatch: false,
          canCreateDispatch: false
        };
    }
  }

  static getBatchPermission(role: UserRole) {
    switch (role) {
      case 'Admin':
      case 'Production Manager':
        return {
          canView: true,
          canCreate: true,
          canEdit: true,
          canIssueMaterial: true,
          canRecordProduction: true,
          canEnterTrialResult: true,
          canCancel: true
        };
      case 'Purchase / Store User':
        return {
          canView: true,
          canCreate: false,
          canEdit: false,
          canIssueMaterial: true,
          canRecordProduction: false,
          canEnterTrialResult: false,
          canCancel: false
        };
      case 'Sales User':
      case 'Dispatch Team':
        return {
          canView: true,
          canCreate: false,
          canEdit: false,
          canIssueMaterial: false,
          canRecordProduction: false,
          canEnterTrialResult: false,
          canCancel: false
        };
      default:
        return {
          canView: false,
          canCreate: false,
          canEdit: false,
          canIssueMaterial: false,
          canRecordProduction: false,
          canEnterTrialResult: false,
          canCancel: false
        };
    }
  }

  static getRawMaterialReceiptPermission(role: UserRole) {
    switch (role) {
      case 'Admin':
      case 'Purchase / Store User':
        return {
          canView: true,
          canCreate: true,
          canEdit: true,
          canApprove: true,
          canCancel: true
        };
      case 'Production Manager':
        return {
          canView: true,
          canCreate: false,
          canEdit: false,
          canApprove: false,
          canCancel: false
        };
      case 'Sales User':
      case 'Dispatch Team':
      default:
        return {
          canView: false,
          canCreate: false,
          canEdit: false,
          canApprove: false,
          canCancel: false
        };
    }
  }

  static getStockPermission(role: UserRole) {
    switch (role) {
      case 'Admin':
        return {
          canView: true,
          canRecordWaste: true,
          canAdjustStock: true,
          canCancelWaste: true
        };
      case 'Production Manager':
        return {
          canView: true,
          canRecordWaste: true,
          canAdjustStock: false, // Grade Stock is View for this role; "Full" (incl. adjustment) is Admin only
          canCancelWaste: false
        };
      case 'Purchase / Store User':
        return {
          canView: true,
          canRecordWaste: false,
          canAdjustStock: false,
          canCancelWaste: false
        };
      case 'Sales User':
      case 'Dispatch Team':
        return {
          canView: true,
          canRecordWaste: false,
          canAdjustStock: false,
          canCancelWaste: false
        };
      default:
        return {
          canView: false,
          canRecordWaste: false,
          canAdjustStock: false,
          canCancelWaste: false
        };
    }
  }

  static getDispatchPermission(role: UserRole) {
    switch (role) {
      case 'Admin':
        return {
          canView: true,
          canCreate: true,
          canEdit: true,
          canDispatch: true,
          canCancel: true
        };
      case 'Dispatch Team':
        return {
          canView: true,
          canCreate: true,
          canEdit: true,
          canDispatch: true,
          canCancel: true // a Draft can be cancelled by the user; a Dispatched record only by the Admin (enforced on cancel)
        };
      case 'Sales User':
      case 'Production Manager':
        return {
          canView: true,
          canCreate: false,
          canEdit: false,
          canDispatch: false,
          canCancel: false
        };
      case 'Purchase / Store User':
      default:
        return {
          canView: false,
          canCreate: false,
          canEdit: false,
          canDispatch: false,
          canCancel: false
        };
    }
  }

  /** Supporting masters (Units, Categories, Waste Reasons) and the Audit Trail are Admin-managed. */
  static canAccessMasters(role: UserRole): boolean {
    return role === 'Admin';
  }
}

// ---------------------------------------------------------------------------
// Matrix-aware permissions (Role Master + Permission Matrix)
//
// Same method names and return shapes as before, so no screen had to change.
//   * Admin  -> always the built-in rules (full access, locked)
//   * a role with a saved matrix -> that matrix
//   * anything else (built-in roles never edited, unknown roles) -> the built-in rules
// ---------------------------------------------------------------------------

/** Build a permission object for one module from a role's matrix. "View" is a prerequisite for everything. */
const buildFromMatrix = (moduleKey: string, matrix: PermissionMatrix): Record<string, boolean> => {
  const mod = getPermissionModule(moduleKey);
  const granted = new Set(matrix[moduleKey] || []);
  const canView = granted.has('canView');
  const out: Record<string, boolean> = { canView, canCreate: false, canEdit: false, canDeactivate: false };
  mod?.actions.forEach((a) => {
    out[a.flag] = canView && granted.has(a.flag);
  });
  return out;
};

const resolve = <R>(role: UserRole, moduleKey: string, builtIn: (r: UserRole) => R): R => {
  if (role === 'Admin') return builtIn(role);
  const matrix = PermissionRegistry.getMatrix(role);
  if (!matrix) return builtIn(role);
  return buildFromMatrix(moduleKey, matrix) as unknown as R;
};

export class PermissionService {
  static getRawMaterialPermission(role: UserRole) {
    return resolve(role, 'raw-materials', BuiltInPermissionRules.getRawMaterialPermission);
  }
  static getGradePermission(role: UserRole) {
    return resolve(role, 'grades', BuiltInPermissionRules.getGradePermission);
  }
  static getRecipePermission(role: UserRole) {
    return resolve(role, 'recipes', BuiltInPermissionRules.getRecipePermission);
  }
  static getSupplierPermission(role: UserRole) {
    return resolve(role, 'suppliers', BuiltInPermissionRules.getSupplierPermission);
  }
  static getCustomerPermission(role: UserRole) {
    return resolve(role, 'customers', BuiltInPermissionRules.getCustomerPermission);
  }
  static getEnquiryPermission(role: UserRole) {
    return resolve(role, 'enquiries', BuiltInPermissionRules.getEnquiryPermission);
  }
  static getSalesOrderPermission(role: UserRole) {
    return resolve(role, 'sales-orders', BuiltInPermissionRules.getSalesOrderPermission);
  }
  static getBatchPermission(role: UserRole) {
    return resolve(role, 'batches', BuiltInPermissionRules.getBatchPermission);
  }
  /** A batch made from a Sales Order needs both: Sales Orders "Create Batch" and Production "Create". */
  static canCreateBatchFromSalesOrder(role: UserRole): boolean {
    return Boolean(
      PermissionService.getSalesOrderPermission(role).canCreateBatch && PermissionService.getBatchPermission(role).canCreate
    );
  }
  static getRawMaterialReceiptPermission(role: UserRole) {
    return resolve(role, 'rm-receipts', BuiltInPermissionRules.getRawMaterialReceiptPermission);
  }
  static getStockPermission(role: UserRole) {
    return resolve(role, 'grade-stock', BuiltInPermissionRules.getStockPermission);
  }
  static getDispatchPermission(role: UserRole) {
    return resolve(role, 'dispatches', BuiltInPermissionRules.getDispatchPermission);
  }

  /** Supporting masters (Units, Categories, Waste Reasons), User Management, Role Master and the Audit Trail stay Admin-managed. */
  static canAccessMasters(role: UserRole): boolean {
    return BuiltInPermissionRules.canAccessMasters(role);
  }

  /** Route guard: can this role open the given screen at all? */
  static canAccessTab(role: UserRole, tab: string): boolean {
    switch (tab) {
      case 'dashboard':
        return true;
      case 'suppliers':
        return PermissionService.getSupplierPermission(role).canView;
      case 'customers':
        return PermissionService.getCustomerPermission(role).canView;
      case 'enquiries':
        return PermissionService.getEnquiryPermission(role).canView;
      case 'sales-orders':
        return PermissionService.getSalesOrderPermission(role).canView;
      case 'batches':
        return PermissionService.getBatchPermission(role).canView;
      case 'material-issue': {
        const batch = PermissionService.getBatchPermission(role);
        return batch.canView && batch.canIssueMaterial;
      }
      case 'grade-stock':
        return PermissionService.getStockPermission(role).canView;
      case 'dispatches':
        return PermissionService.getDispatchPermission(role).canView;
      case 'raw-materials':
        return PermissionService.getRawMaterialPermission(role).canView;
      case 'rm-receipts':
        return PermissionService.getRawMaterialReceiptPermission(role).canView;
      case 'grades':
        return PermissionService.getGradePermission(role).canView;
      case 'grade-recipes':
      case 'recipe-calculator':
        return PermissionService.getRecipePermission(role).canView;
      case 'units':
      case 'rm-categories':
      case 'grade-categories':
      case 'waste-reasons':
      case 'audit-trail':
      case 'users':
        return PermissionService.canAccessMasters(role);
      case 'master-data':
        return (
          PermissionService.getGradePermission(role).canView ||
          PermissionService.getRecipePermission(role).canView ||
          PermissionService.getSupplierPermission(role).canView ||
          PermissionService.canAccessMasters(role)
        );
      default:
        return false;
    }
  }
}

/** The permission set of a built-in role as a matrix (used as the starting point in the Permission Matrix). */
export const getBuiltInMatrix = (role: UserRole): PermissionMatrix => {
  const out: PermissionMatrix = {};
  const getters: Record<string, (r: UserRole) => object> = {
    'raw-materials': BuiltInPermissionRules.getRawMaterialPermission,
    'rm-receipts': BuiltInPermissionRules.getRawMaterialReceiptPermission,
    suppliers: BuiltInPermissionRules.getSupplierPermission,
    grades: BuiltInPermissionRules.getGradePermission,
    recipes: BuiltInPermissionRules.getRecipePermission,
    customers: BuiltInPermissionRules.getCustomerPermission,
    enquiries: BuiltInPermissionRules.getEnquiryPermission,
    'sales-orders': BuiltInPermissionRules.getSalesOrderPermission,
    batches: BuiltInPermissionRules.getBatchPermission,
    'grade-stock': BuiltInPermissionRules.getStockPermission,
    dispatches: BuiltInPermissionRules.getDispatchPermission
  };
  PERMISSION_MODULES.forEach((m) => {
    const perm = getters[m.key](role) as Record<string, unknown>;
    out[m.key] = m.actions.filter((a) => perm[a.flag] === true).map((a) => a.flag);
  });
  return out;
};
