import {
  RawMaterial,
  StockLedgerEntry,
  Grade,
  GradeRecipe,
  UnitOfMeasurement,
  RawMaterialCategory,
  GradeCategory,
  AuditLog,
  User,
  UserRole,
  Customer,
  Enquiry,
  SalesOrder,
  BatchWorkOrder,
  GradeStockLedgerEntry,
  WasteRecord,
  WasteReasonMasterItem,
  DispatchRecord,
  RawMaterialReceipt,
  Supplier,
  StorageLocation
} from '../types';

export const INITIAL_USERS: User[] = [
  {
    id: 'usr-admin-1',
    name: 'Rajesh Sharma',
    email: 'admin@jaypolymers.com',
    role: 'Admin',
    avatar: 'RS',
    password: 'admin123',
    status: 'Active'
  },
  {
    id: 'usr-sales-1',
    name: 'Ankit Patel',
    email: 'sales@jaypolymers.com',
    role: 'Sales User',
    avatar: 'AP',
    password: 'sales123',
    status: 'Active'
  },
  {
    id: 'usr-prod-1',
    name: 'Vikram Singh',
    email: 'production@jaypolymers.com',
    role: 'Production Manager',
    avatar: 'VS',
    password: 'prod123',
    status: 'Active'
  },
  {
    id: 'usr-store-1',
    name: 'Suresh Kumar',
    email: 'store@jaypolymers.com',
    role: 'Purchase / Store User',
    avatar: 'SK',
    password: 'store123',
    status: 'Active'
  },
  {
    id: 'usr-dispatch-1',
    name: 'Mahesh Verma',
    email: 'dispatch@jaypolymers.com',
    role: 'Dispatch Team',
    avatar: 'MV',
    password: 'dispatch123',
    status: 'Active'
  }
];

export const CURRENT_USER: User = INITIAL_USERS[0];

const INITIAL_UNITS: UnitOfMeasurement[] = [
  { id: 'unit-kg', name: 'Kilogram', shortCode: 'KG', family: 'Weight', factorToBase: 1, status: 'Active' },
  { id: 'unit-mt', name: 'Metric Tonne', shortCode: 'MT', family: 'Weight', factorToBase: 1000, status: 'Active' },
  { id: 'unit-g', name: 'Gram', shortCode: 'g', family: 'Weight', factorToBase: 0.001, status: 'Active' },
  { id: 'unit-l', name: 'Litre', shortCode: 'L', family: 'Volume', factorToBase: 1, status: 'Active' },
  { id: 'unit-nos', name: 'Numbers / Bags', shortCode: 'Nos', family: 'Count', factorToBase: 1, status: 'Active' }
];

const INITIAL_RM_CATEGORIES: RawMaterialCategory[] = [
  { id: 'cat-rm-polymer', name: 'Polymer', description: 'Base virgin polymer resins & pellets', status: 'Active' },
  { id: 'cat-rm-additive', name: 'Additive', description: 'Masterbatches, stabilizers, UV & slip agents', status: 'Active' },
  { id: 'cat-rm-filler', name: 'Filler', description: 'Mineral fillers, calcium carbonate, talc', status: 'Active' },
  { id: 'cat-rm-pigment', name: 'Pigment', description: 'Color masterbatch & optical brighteners', status: 'Active' }
];

const INITIAL_GRADE_CATEGORIES: GradeCategory[] = [
  { id: 'cat-gr-film', name: 'Polymer Film Grade', status: 'Active' },
  { id: 'cat-gr-injection', name: 'Injection Moulding Grade', status: 'Active' },
  { id: 'cat-gr-blow', name: 'Blow Moulding Grade', status: 'Active' },
  { id: 'cat-gr-compound', name: 'Engineering Compound', status: 'Active' }
];

const INITIAL_RAW_MATERIALS: RawMaterial[] = [
  {
    id: 'rm-001',
    code: 'RM-001',
    name: 'LLDPE Granules',
    categoryId: 'cat-rm-polymer',
    unitId: 'unit-kg',
    reorderLevel: 1000,
    availableStock: 5250,
    reservedQty: 0,
    defaultSupplier: 'Reliance Industries Ltd',
    storageLocation: 'Silo A-1',
    remarks: 'Prime film grade extrusion resin',
    status: 'Active',
    lastUpdated: new Date(Date.now() - 3600000 * 2).toISOString(),
    createdAt: new Date(Date.now() - 86400000 * 15).toISOString()
  },
  {
    id: 'rm-005',
    code: 'RM-005',
    name: 'Masterbatch White',
    categoryId: 'cat-rm-additive',
    unitId: 'unit-kg',
    reorderLevel: 100,
    availableStock: 650,
    reservedQty: 0,
    defaultSupplier: 'Clariant Chemicals',
    storageLocation: 'Warehouse Rack B-3',
    remarks: '70% TiO2 concentration rutile white',
    status: 'Active',
    lastUpdated: new Date(Date.now() - 3600000 * 4).toISOString(),
    createdAt: new Date(Date.now() - 86400000 * 15).toISOString()
  },
  {
    id: 'rm-007',
    code: 'RM-007',
    name: 'Calcium Carbonate',
    categoryId: 'cat-rm-filler',
    unitId: 'unit-kg',
    reorderLevel: 500,
    availableStock: 3500,
    reservedQty: 0,
    defaultSupplier: '20 Microns Ltd',
    storageLocation: 'Warehouse Bay C-2',
    remarks: 'Surface treated micro-calcite filler',
    status: 'Active',
    lastUpdated: new Date(Date.now() - 3600000 * 6).toISOString(),
    createdAt: new Date(Date.now() - 86400000 * 15).toISOString()
  },
  {
    id: 'rm-010',
    code: 'RM-010',
    name: 'Anti Block Agent',
    categoryId: 'cat-rm-additive',
    unitId: 'unit-kg',
    reorderLevel: 50,
    availableStock: 150,
    reservedQty: 0,
    defaultSupplier: 'Fine Organics',
    storageLocation: 'Chemical Store D-1',
    remarks: 'Natural silica based anti-blocking additive',
    status: 'Active',
    lastUpdated: new Date(Date.now() - 3600000 * 8).toISOString(),
    createdAt: new Date(Date.now() - 86400000 * 15).toISOString()
  },
  {
    id: 'rm-012',
    code: 'RM-012',
    name: 'HDPE Granules',
    categoryId: 'cat-rm-polymer',
    unitId: 'unit-kg',
    reorderLevel: 1000,
    availableStock: 840,
    reservedQty: 100,
    defaultSupplier: 'GAIL India',
    storageLocation: 'Silo A-2',
    remarks: 'High molecular weight blow moulding grade',
    status: 'Active',
    lastUpdated: new Date(Date.now() - 3600000 * 12).toISOString(),
    createdAt: new Date(Date.now() - 86400000 * 15).toISOString()
  },
  {
    id: 'rm-015',
    code: 'RM-015',
    name: 'Slip Additive (Erucamide)',
    categoryId: 'cat-rm-additive',
    unitId: 'unit-kg',
    reorderLevel: 25,
    availableStock: 0,
    reservedQty: 0,
    defaultSupplier: 'Croda Polymer Additives',
    storageLocation: 'Chemical Store D-2',
    remarks: 'Fast migrating slip agent',
    status: 'Active',
    lastUpdated: new Date(Date.now() - 3600000 * 20).toISOString(),
    createdAt: new Date(Date.now() - 86400000 * 15).toISOString()
  }
];

const INITIAL_STOCK_LEDGER: StockLedgerEntry[] = [
  {
    id: 'led-1',
    rawMaterialId: 'rm-001',
    movementType: 'Opening Stock',
    quantityDelta: 5000,
    balanceAfter: 5000,
    unitId: 'unit-kg',
    referenceType: 'Initial System Migration',
    referenceId: 'INIT-2026',
    createdBy: 'Rajesh Sharma',
    createdAt: new Date(Date.now() - 86400000 * 5).toISOString()
  },
  {
    id: 'led-2',
    rawMaterialId: 'rm-001',
    movementType: 'Material Receipt',
    quantityDelta: 250,
    balanceAfter: 5250,
    unitId: 'unit-kg',
    referenceType: 'Goods Receipt Note',
    referenceId: 'GRN-4029',
    createdBy: 'Store Team',
    createdAt: new Date(Date.now() - 3600000 * 2).toISOString()
  },
  {
    id: 'led-3',
    rawMaterialId: 'rm-005',
    movementType: 'Opening Stock',
    quantityDelta: 650,
    balanceAfter: 650,
    unitId: 'unit-kg',
    referenceType: 'Initial System Migration',
    referenceId: 'INIT-2026',
    createdBy: 'Rajesh Sharma',
    createdAt: new Date(Date.now() - 86400000 * 5).toISOString()
  },
  {
    id: 'led-4',
    rawMaterialId: 'rm-007',
    movementType: 'Opening Stock',
    quantityDelta: 3500,
    balanceAfter: 3500,
    unitId: 'unit-kg',
    referenceType: 'Initial System Migration',
    referenceId: 'INIT-2026',
    createdBy: 'Rajesh Sharma',
    createdAt: new Date(Date.now() - 86400000 * 5).toISOString()
  },
  {
    id: 'led-5',
    rawMaterialId: 'rm-010',
    movementType: 'Opening Stock',
    quantityDelta: 150,
    balanceAfter: 150,
    unitId: 'unit-kg',
    referenceType: 'Initial System Migration',
    referenceId: 'INIT-2026',
    createdBy: 'Rajesh Sharma',
    createdAt: new Date(Date.now() - 86400000 * 5).toISOString()
  },
  {
    id: 'led-6',
    rawMaterialId: 'rm-012',
    movementType: 'Opening Stock',
    quantityDelta: 1200,
    balanceAfter: 1200,
    unitId: 'unit-kg',
    referenceType: 'Initial System Migration',
    referenceId: 'INIT-2026',
    createdBy: 'Rajesh Sharma',
    createdAt: new Date(Date.now() - 86400000 * 5).toISOString()
  },
  {
    id: 'led-7',
    rawMaterialId: 'rm-012',
    movementType: 'Issue to Batch',
    quantityDelta: -360,
    balanceAfter: 840,
    unitId: 'unit-kg',
    referenceType: 'Production Batch',
    referenceId: 'BATCH-2026-081',
    createdBy: 'Production Manager',
    createdAt: new Date(Date.now() - 3600000 * 12).toISOString()
  }
];

const INITIAL_GRADES: Grade[] = [
  {
    id: 'gr-001',
    code: 'GR-001',
    name: 'Film Grade – White',
    categoryId: 'cat-gr-film',
    unitId: 'unit-kg',
    specifications: 'MFI: 2.0 g/10min, Density: 0.923 g/cc, Color: Gloss White (L* 94.2)',
    description: 'High tensile strength white masterbatch compounding recipe for multilayer blown film.',
    imageUrl: 'https://images.unsplash.com/photo-1590402494587-44b71d7772f6?auto=format&fit=crop&w=600&q=80',
    reorderLevel: 2000,
    status: 'Active',
    activeRecipeVersion: 'V1',
    lastUpdated: new Date(Date.now() - 86400000 * 2).toISOString(),
    createdAt: new Date(Date.now() - 86400000 * 20).toISOString()
  },
  {
    id: 'gr-002',
    code: 'GR-002',
    name: 'Injection Grade – Black',
    categoryId: 'cat-gr-injection',
    unitId: 'unit-kg',
    specifications: 'MFI: 12.0 g/10min, High impact copolymer, Jet Black',
    description: 'General purpose black injection moulding compound for crates and automotive parts.',
    imageUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=600&q=80',
    reorderLevel: 1500,
    status: 'Active',
    activeRecipeVersion: undefined, // "Not Available"
    lastUpdated: new Date(Date.now() - 86400000 * 4).toISOString(),
    createdAt: new Date(Date.now() - 86400000 * 10).toISOString()
  },
  {
    id: 'gr-003',
    code: 'GR-003',
    name: 'Blow Moulding Grade – Natural',
    categoryId: 'cat-gr-blow',
    unitId: 'unit-kg',
    specifications: 'High ESCR, Density: 0.954 g/cc, High melt strength',
    description: 'Bottle and container extrusion grade with excellent chemical resistance.',
    reorderLevel: 1000,
    status: 'Active',
    activeRecipeVersion: undefined,
    lastUpdated: new Date(Date.now() - 86400000 * 6).toISOString(),
    createdAt: new Date(Date.now() - 86400000 * 12).toISOString()
  }
];

const INITIAL_RECIPES: GradeRecipe[] = [
  {
    id: 'REC-001',
    gradeId: 'gr-001',
    version: 'V1',
    baseBatchQuantity: 100,
    baseBatchUnitId: 'unit-kg',
    wastagePercent: 0,
    status: 'Active',
    remarks: 'Approved standard baseline formula for Film Grade - White (100 KG base batch)',
    items: [
      {
        id: 'item-1',
        recipeId: 'REC-001',
        rawMaterialId: 'rm-001', // LLDPE Granules
        quantity: 90,
        unitId: 'unit-kg',
        percentageOfBatch: 90,
        remarks: 'Base polymer matrix'
      },
      {
        id: 'item-2',
        recipeId: 'REC-001',
        rawMaterialId: 'rm-005', // Masterbatch White
        quantity: 5,
        unitId: 'unit-kg',
        percentageOfBatch: 5,
        remarks: 'High opacity pigment concentrate'
      },
      {
        id: 'item-3',
        recipeId: 'REC-001',
        rawMaterialId: 'rm-007', // Calcium Carbonate
        quantity: 4,
        unitId: 'unit-kg',
        percentageOfBatch: 4,
        remarks: 'Structural modifier & cooling aid'
      },
      {
        id: 'item-4',
        recipeId: 'REC-001',
        rawMaterialId: 'rm-010', // Anti Block Agent
        quantity: 1,
        unitId: 'unit-kg',
        percentageOfBatch: 1,
        remarks: 'Surface anti-tack slip modifier'
      }
    ],
    createdBy: 'Rajesh Sharma (Admin)',
    createdAt: new Date(Date.now() - 86400000 * 10).toISOString(),
    updatedAt: new Date(Date.now() - 86400000 * 10).toISOString()
  }
];

const INITIAL_AUDIT_LOGS: AuditLog[] = [
  {
    id: 'aud-1',
    entityType: 'RawMaterial',
    entityId: 'rm-001',
    entityName: 'RM-001 (LLDPE Granules)',
    action: 'CREATE',
    details: 'Initial raw material master created with Opening Stock: 5,000 KG',
    actor: 'Rajesh Sharma',
    actorRole: 'Admin',
    createdAt: new Date(Date.now() - 86400000 * 15).toISOString()
  },
  {
    id: 'aud-2',
    entityType: 'Grade',
    entityId: 'gr-001',
    entityName: 'GR-001 (Film Grade – White)',
    action: 'CREATE',
    details: 'Grade master registered with unit: KG',
    actor: 'Rajesh Sharma',
    actorRole: 'Admin',
    createdAt: new Date(Date.now() - 86400000 * 12).toISOString()
  },
  {
    id: 'aud-3',
    entityType: 'GradeRecipe',
    entityId: 'REC-001',
    entityName: 'REC-001 (V1) for GR-001',
    action: 'ACTIVATE',
    details: 'Recipe V1 activated. Base Batch: 100 KG, 4 raw materials totaling 100 KG (100%)',
    actor: 'Rajesh Sharma',
    actorRole: 'Admin',
    createdAt: new Date(Date.now() - 86400000 * 10).toISOString()
  }
];

const INITIAL_CUSTOMERS: Customer[] = [
  {
    id: 'cus-001',
    code: 'CUS-001',
    name: 'Polypack Industries Ltd.',
    contactPerson: 'Amit Patel',
    mobile: '9876543210',
    email: 'orders@polypack.in',
    billingAddress: 'Plot 42, GIDC Vatva Industrial Area',
    deliveryAddress: 'Plot 42, GIDC Vatva Industrial Area',
    city: 'Ahmedabad',
    state: 'Gujarat',
    pincode: '382445',
    gstNumber: '24AAACP1234A1Z5',
    remarks: 'Key customer for high-clarity blown film grade',
    status: 'Active',
    openEnquiriesCount: 2,
    openSalesOrdersCount: 1,
    gradeStockCount: 1,
    createdAt: new Date(Date.now() - 86400000 * 20).toISOString(),
    lastUpdated: new Date(Date.now() - 86400000 * 3).toISOString()
  },
  {
    id: 'cus-002',
    code: 'CUS-002',
    name: 'Apex Extrusions Pvt. Ltd.',
    contactPerson: 'Vikas Malhotra',
    mobile: '9823012345',
    email: 'purchase@apexextrusions.com',
    billingAddress: 'Survey 118, Sachin GIDC Main Road',
    deliveryAddress: 'Survey 118, Sachin GIDC Main Road',
    city: 'Surat',
    state: 'Gujarat',
    pincode: '394230',
    gstNumber: '24AABCA5678B1Z2',
    remarks: 'Consistent buyer of natural compound grades',
    status: 'Active',
    openEnquiriesCount: 1,
    openSalesOrdersCount: 0,
    gradeStockCount: 0,
    createdAt: new Date(Date.now() - 86400000 * 18).toISOString(),
    lastUpdated: new Date(Date.now() - 86400000 * 5).toISOString()
  },
  {
    id: 'cus-003',
    code: 'CUS-003',
    name: 'National Polymers Corporation',
    contactPerson: 'Sunil Jain',
    mobile: '9811098765',
    email: 'sjain@natpolymers.co.in',
    billingAddress: 'Unit 4, MIDC Andheri East, Polymer Zone',
    deliveryAddress: 'Godown 12, Bhiwandi Logistics Park, Thane',
    city: 'Mumbai',
    state: 'Maharashtra',
    pincode: '400093',
    gstNumber: '27AAACN9012C1Z8',
    remarks: 'Major industrial packaging client',
    status: 'Active',
    openEnquiriesCount: 0,
    openSalesOrdersCount: 2,
    gradeStockCount: 1,
    createdAt: new Date(Date.now() - 86400000 * 25).toISOString(),
    lastUpdated: new Date(Date.now() - 86400000 * 1).toISOString()
  }
];

export const INITIAL_SUPPLIERS: Supplier[] = [
  {
    id: 'sup-001',
    code: 'SUP-001',
    name: 'Reliance Industries Ltd',
    contactPerson: 'Rajesh Varma',
    mobile: '9820011223',
    email: 'polymers.sales@ril.com',
    address: 'Maker Chambers IV, Nariman Point',
    city: 'Mumbai',
    state: 'Maharashtra',
    pincode: '400021',
    gstNumber: '27AAACR5055K1Z1',
    paymentTerms: '30 days',
    remarks: 'Primary virgin polymer granules supplier',
    status: 'Active',
    createdAt: new Date(Date.now() - 86400000 * 30).toISOString(),
    lastUpdated: new Date(Date.now() - 86400000 * 5).toISOString()
  },
  {
    id: 'sup-002',
    code: 'SUP-002',
    name: 'Clariant Chemicals',
    contactPerson: 'Ketan Parikh',
    mobile: '9825098765',
    email: 'ketan.parikh@clariant.com',
    address: 'Reliable Tech Park, Airoli',
    city: 'Navi Mumbai',
    state: 'Maharashtra',
    pincode: '400708',
    gstNumber: '27AAACC2020L1Z4',
    paymentTerms: '45 days',
    remarks: 'Masterbatch and colorant specialist',
    status: 'Active',
    createdAt: new Date(Date.now() - 86400000 * 25).toISOString(),
    lastUpdated: new Date(Date.now() - 86400000 * 4).toISOString()
  },
  {
    id: 'sup-003',
    code: 'SUP-003',
    name: '20 Microns Ltd',
    contactPerson: 'Mahesh Joshi',
    mobile: '9879123456',
    email: 'sales@20microns.com',
    address: '307, Regent Tower, Race Course',
    city: 'Vadodara',
    state: 'Gujarat',
    pincode: '390007',
    gstNumber: '24AAACT1234F1Z8',
    paymentTerms: '30 days',
    remarks: 'Micro-calcite and mineral fillers',
    status: 'Active',
    createdAt: new Date(Date.now() - 86400000 * 20).toISOString(),
    lastUpdated: new Date(Date.now() - 86400000 * 3).toISOString()
  },
  {
    id: 'sup-004',
    code: 'SUP-004',
    name: 'Fine Organics',
    contactPerson: 'Nilesh Shah',
    mobile: '9833054321',
    email: 'info@fineorganics.com',
    address: 'Fine House, Anandji Lane, Ghatkopar East',
    city: 'Mumbai',
    state: 'Maharashtra',
    pincode: '400077',
    gstNumber: '27AAACF8899M1Z2',
    paymentTerms: '30 days',
    remarks: 'Speciality polymer additives and anti-block agents',
    status: 'Active',
    createdAt: new Date(Date.now() - 86400000 * 18).toISOString(),
    lastUpdated: new Date(Date.now() - 86400000 * 2).toISOString()
  },
  {
    id: 'sup-005',
    code: 'SUP-005',
    name: 'GAIL India',
    contactPerson: 'Sanjay Mehra',
    mobile: '9810012398',
    email: 'polymers@gail.co.in',
    address: '16, Bhikaiji Cama Place, R.K. Puram',
    city: 'New Delhi',
    state: 'Delhi',
    pincode: '110066',
    gstNumber: '07AAACG0545C1Z3',
    paymentTerms: '15 days',
    remarks: 'Blow moulding and extrusion HDPE grades',
    status: 'Active',
    createdAt: new Date(Date.now() - 86400000 * 15).toISOString(),
    lastUpdated: new Date(Date.now() - 86400000 * 1).toISOString()
  },
  {
    id: 'sup-006',
    code: 'SUP-006',
    name: 'Croda Polymer Additives',
    contactPerson: 'Anand Kulkarni',
    mobile: '9820543219',
    email: 'anand.kulkarni@croda.com',
    address: 'Plot 1/1, TTC Industrial Area, Thane Belapur Road',
    city: 'Navi Mumbai',
    state: 'Maharashtra',
    pincode: '400705',
    gstNumber: '27AAACC4321N1Z5',
    paymentTerms: '30 days',
    remarks: 'Fast migrating slip agent and anti-static additives',
    status: 'Active',
    createdAt: new Date(Date.now() - 86400000 * 12).toISOString(),
    lastUpdated: new Date(Date.now() - 86400000 * 1).toISOString()
  }
];

export const INITIAL_ENQUIRIES: Enquiry[] = [
  {
    id: 'enq-001',
    enquiryNo: 'ENQ-001',
    enquiryDate: '2026-10-10',
    customerId: 'cus-001',
    customerName: 'Polypack Industries Ltd.',
    contactPerson: 'Amit Patel',
    enquirySource: 'Email',
    expectedDeliveryDate: '2026-10-25',
    stage: 'Won',
    followUpDate: '2026-10-18',
    remarks: 'Urgent delivery required for Diwali packaging run',
    linkedSalesOrderNo: 'SO-2026-0045',
    createdBy: 'Rajesh Sharma',
    createdAt: new Date(Date.now() - 86400000 * 6).toISOString(),
    lastUpdated: new Date(Date.now() - 86400000 * 2).toISOString(),
    items: [
      {
        id: 'item-001-1',
        gradeId: 'gr-001',
        gradeCode: 'GR-001',
        gradeName: 'Film Grade – White',
        requiredQuantity: 2500,
        unit: 'KG',
        activeRecipeVersion: 'V1',
        specialRequirement: 'High gloss white, 25kg standard export sacks'
      }
    ],
    stageHistory: [
      {
        id: 'hist-001-1',
        stage: 'New',
        changedBy: 'Rajesh Sharma',
        changedByRole: 'Admin',
        timestamp: new Date(Date.now() - 86400000 * 6).toISOString(),
        remark: 'Received enquiry via email with drawing specs'
      },
      {
        id: 'hist-001-2',
        stage: 'In Discussion',
        changedBy: 'Rajesh Sharma',
        changedByRole: 'Admin',
        timestamp: new Date(Date.now() - 86400000 * 4).toISOString(),
        remark: 'Discussed quantity slabs and lead time'
      },
      {
        id: 'hist-001-3',
        stage: 'Quotation Sent',
        changedBy: 'Rajesh Sharma',
        changedByRole: 'Admin',
        timestamp: new Date(Date.now() - 86400000 * 3).toISOString(),
        remark: 'Formal commercial quotation submitted'
      },
      {
        id: 'hist-001-4',
        stage: 'Won',
        changedBy: 'Rajesh Sharma',
        changedByRole: 'Admin',
        timestamp: new Date(Date.now() - 86400000 * 2).toISOString(),
        remark: 'Purchase order received from client'
      }
    ]
  },
  {
    id: 'enq-002',
    enquiryNo: 'ENQ-002',
    enquiryDate: '2026-10-12',
    customerId: 'cus-001',
    customerName: 'Polypack Industries Ltd.',
    contactPerson: 'Amit Patel',
    enquirySource: 'Phone',
    expectedDeliveryDate: '2026-10-30',
    stage: 'In Discussion',
    followUpDate: '2026-10-18',
    remarks: 'Sample required for trial test before bulk order',
    createdBy: 'Sales User',
    createdAt: new Date(Date.now() - 86400000 * 4).toISOString(),
    lastUpdated: new Date(Date.now() - 86400000 * 1).toISOString(),
    items: [
      {
        id: 'item-002-1',
        gradeId: 'gr-002',
        gradeCode: 'GR-002',
        gradeName: 'Injection Grade – Black',
        requiredQuantity: 1200,
        unit: 'KG',
        activeRecipeVersion: 'Not Available',
        specialRequirement: 'Trial run test needed'
      }
    ],
    stageHistory: [
      {
        id: 'hist-002-1',
        stage: 'New',
        changedBy: 'Sales User',
        changedByRole: 'Sales User',
        timestamp: new Date(Date.now() - 86400000 * 4).toISOString(),
        remark: 'Customer called inquiring about black compounding'
      },
      {
        id: 'hist-002-2',
        stage: 'In Discussion',
        changedBy: 'Sales User',
        changedByRole: 'Sales User',
        timestamp: new Date(Date.now() - 86400000 * 1).toISOString(),
        remark: 'Shared tech datasheet with production head'
      }
    ]
  },
  {
    id: 'enq-003',
    enquiryNo: 'ENQ-003',
    enquiryDate: '2026-10-14',
    customerId: 'cus-002',
    customerName: 'Apex Extrusions Pvt. Ltd.',
    contactPerson: 'Vikas Malhotra',
    enquirySource: 'Visit',
    expectedDeliveryDate: '2026-11-05',
    stage: 'Quotation Sent',
    followUpDate: '2026-10-20',
    remarks: 'Met at plant, reviewing extrusion compound line',
    createdBy: 'Rajesh Sharma',
    createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
    lastUpdated: new Date(Date.now() - 86400000 * 1).toISOString(),
    items: [
      {
        id: 'item-003-1',
        gradeId: 'gr-001',
        gradeCode: 'GR-001',
        gradeName: 'Film Grade – White',
        requiredQuantity: 4500,
        unit: 'KG',
        activeRecipeVersion: 'V1',
        specialRequirement: 'MFI around 2.0 g/10min'
      },
      {
        id: 'item-003-2',
        gradeId: 'gr-003',
        gradeCode: 'GR-003',
        gradeName: 'Blow Moulding Grade – Natural',
        requiredQuantity: 1500,
        unit: 'KG',
        activeRecipeVersion: 'Not Available',
        specialRequirement: 'Moisture < 0.05%'
      }
    ],
    stageHistory: [
      {
        id: 'hist-003-1',
        stage: 'New',
        changedBy: 'Rajesh Sharma',
        changedByRole: 'Admin',
        timestamp: new Date(Date.now() - 86400000 * 2).toISOString(),
        remark: 'Site visit meeting note'
      },
      {
        id: 'hist-003-2',
        stage: 'Quotation Sent',
        changedBy: 'Rajesh Sharma',
        changedByRole: 'Admin',
        timestamp: new Date(Date.now() - 86400000 * 1).toISOString(),
        remark: 'Sent comprehensive quote for both grades'
      }
    ]
  }
];

const INITIAL_SALES_ORDERS: SalesOrder[] = [
  {
    id: 'so-001',
    salesOrderNo: 'SO-001',
    salesOrderDate: '2026-10-12',
    customerId: 'cus-001',
    customerName: 'Polypack Industries Ltd.',
    enquiryId: 'enq-001',
    enquiryNo: 'ENQ-001',
    customerPoNo: 'PO-POLY-9921',
    customerPoDate: '2026-10-11',
    deliveryDate: '2026-10-25',
    deliveryAddress: 'Plot 42, GIDC Industrial Estate, Vatva, Ahmedabad, Gujarat - 382445',
    remarks: 'Dispatched 3,000 KG against 5,000 KG. Production for remaining completed.',
    status: 'Partially Dispatched',
    items: [
      {
        id: 'so-item-001-1',
        gradeId: 'gr-001',
        gradeCode: 'GR-001',
        gradeName: 'Film Grade – White',
        unit: 'KG',
        activeRecipeVersion: 'V1',
        orderedQty: 5000,
        batchQty: 5000,
        dispatchedQty: 3000,
        pendingQty: 2000,
        lineDeliveryDate: '2026-10-25',
        remarks: 'Direct delivery to plant gate 2'
      }
    ],
    linkedBatches: [
      {
        id: 'bat-001',
        batchNo: 'BATCH-2026-101',
        gradeCode: 'GR-001',
        gradeName: 'Film Grade – White',
        type: 'Main Batch',
        status: 'Completed',
        producedQty: 5000,
        unit: 'KG'
      }
    ],
    linkedDispatches: [
      {
        id: 'dsp-001',
        dispatchNo: 'DSP-2026-088',
        gradeName: 'Film Grade – White',
        type: 'Partial Dispatch',
        quantity: 3000,
        unit: 'KG',
        dispatchDate: '2026-10-14'
      }
    ],
    history: [
      {
        id: 'so-hist-1',
        action: 'Created',
        changedBy: 'Rajesh Sharma',
        changedByRole: 'Admin',
        timestamp: '2026-10-12T10:30:00.000Z',
        details: 'Sales Order created from won enquiry ENQ-001'
      },
      {
        id: 'so-hist-2',
        action: 'Batch Linked',
        changedBy: 'Rajesh Sharma',
        changedByRole: 'Admin',
        timestamp: '2026-10-12T14:15:00.000Z',
        details: 'Main batch BATCH-2026-101 (5,000 KG) planned for production'
      },
      {
        id: 'so-hist-3',
        action: 'Dispatch Recorded',
        changedBy: 'Rajesh Sharma',
        changedByRole: 'Admin',
        timestamp: '2026-10-14T16:00:00.000Z',
        details: 'Dispatched 3,000 KG under DSP-2026-088. Order status updated to Partially Dispatched.'
      }
    ],
    createdBy: 'Rajesh Sharma',
    createdAt: '2026-10-12T10:30:00.000Z',
    lastUpdated: '2026-10-14T16:00:00.000Z'
  },
  {
    id: 'so-002',
    salesOrderNo: 'SO-002',
    salesOrderDate: '2026-10-15',
    customerId: 'cus-003',
    customerName: 'Shree Krishna Polymers',
    deliveryDate: '2026-10-28',
    deliveryAddress: 'Survey No. 118, Behind Ring Road Toll, Sanand, Gujarat - 382110',
    remarks: 'Recipe formulation in progress before scheduling main batch.',
    status: 'Open',
    items: [
      {
        id: 'so-item-002-1',
        gradeId: 'gr-002',
        gradeCode: 'GR-002',
        gradeName: 'Injection Moulding Grade – Blue',
        unit: 'KG',
        activeRecipeVersion: 'V2',
        orderedQty: 2500,
        batchQty: 0,
        dispatchedQty: 0,
        pendingQty: 2500,
        lineDeliveryDate: '2026-10-28'
      }
    ],
    linkedBatches: [],
    linkedDispatches: [],
    history: [
      {
        id: 'so-hist-2-1',
        action: 'Created',
        changedBy: 'Rajesh Sharma',
        changedByRole: 'Admin',
        timestamp: '2026-10-15T09:15:00.000Z',
        details: 'Direct sales order registered without enquiry'
      }
    ],
    createdBy: 'Rajesh Sharma',
    createdAt: '2026-10-15T09:15:00.000Z',
    lastUpdated: '2026-10-15T09:15:00.000Z'
  }
];

const INITIAL_WASTE_REASONS: WasteReasonMasterItem[] = [
  { id: 'wst-1', reasonName: 'Off-Specification', description: 'Product did not meet technical quality parameters', status: 'Active' },
  { id: 'wst-2', reasonName: 'Spillage / Loss in Process', description: 'Material lost during machinery startup or handling', status: 'Active' },
  { id: 'wst-3', reasonName: 'Contamination', description: 'Foreign particle or foreign polymer batch contamination', status: 'Active' },
  { id: 'wst-4', reasonName: 'Damaged in Storage', description: 'Physical damage to pallet or packaging in godown', status: 'Active' },
  { id: 'wst-5', reasonName: 'Quality Rejection', description: 'Failed lab inspection tests', status: 'Active' },
  { id: 'wst-6', reasonName: 'Expired Stock', description: 'Crossed shelf-life stability period', status: 'Active' },
  { id: 'wst-7', reasonName: 'Other', description: 'Other unclassified operational reason (remarks required)', status: 'Active' }
];

export const INITIAL_STORAGE_LOCATIONS: StorageLocation[] = [
  { id: 'loc-1', name: 'Main Warehouse', description: 'Central raw material receiving & storage warehouse', status: 'Active' },
  { id: 'loc-2', name: 'Silo A-1', description: 'Polymer granules bulk silo unit A-1', status: 'Active' },
  { id: 'loc-3', name: 'Silo A-2', description: 'Polymer granules bulk silo unit A-2', status: 'Active' },
  { id: 'loc-4', name: 'Warehouse Rack B-3', description: 'Pallet racking for additives and pigments', status: 'Active' },
  { id: 'loc-5', name: 'Warehouse Bay C-2', description: 'Staging area for incoming inspection', status: 'Active' },
  { id: 'loc-6', name: 'Central Cold Storage', description: 'Temperature controlled storage for specialty chemicals', status: 'Active' }
];

const INITIAL_BATCHES: BatchWorkOrder[] = [
  {
    id: 'batch-001',
    batchNo: 'BT-001',
    batchDate: '2026-10-10',
    batchType: 'Trial',
    trialVersion: 'T1',
    gradeId: 'gr-001',
    gradeCode: 'GR-001',
    gradeName: 'Film Grade – White',
    customerName: 'General Stock',
    requiredQuantity: 1, // 1 KG = 1000g
    unit: 'KG',
    recipeVersion: 'V1',
    status: 'Completed',
    producedQty: 0,
    totalWasteQty: 0,
    trialResult: 'Rejected',
    testRemarks: 'Melt index acceptable but whiteness is low (needs more Masterbatch White).',
    testedBy: 'Rajesh Sharma',
    resultDate: '2026-10-10',
    rawMaterials: [
      {
        id: 'brm-1',
        rawMaterialId: 'rm-001',
        rawMaterialCode: 'RM-001',
        rawMaterialName: 'LLDPE Granules',
        recipeQty: 90,
        requiredQty: 0.9,
        finalRequiredQty: 0.9,
        percentageOfBatch: 90,
        availableStock: 5250,
        result: 'Sufficient',
        issuedQty: 0.9,
        balanceToIssue: 0,
        unit: 'KG'
      },
      {
        id: 'brm-2',
        rawMaterialId: 'rm-002',
        rawMaterialCode: 'RM-002',
        rawMaterialName: 'Masterbatch White',
        recipeQty: 5,
        requiredQty: 0.05,
        finalRequiredQty: 0.05,
        percentageOfBatch: 5,
        availableStock: 350,
        result: 'Sufficient',
        issuedQty: 0.05,
        balanceToIssue: 0,
        unit: 'KG'
      },
      {
        id: 'brm-3',
        rawMaterialId: 'rm-003',
        rawMaterialCode: 'RM-003',
        rawMaterialName: 'Calcium Carbonate',
        recipeQty: 4,
        requiredQty: 0.04,
        finalRequiredQty: 0.04,
        percentageOfBatch: 4,
        availableStock: 800,
        result: 'Sufficient',
        issuedQty: 0.04,
        balanceToIssue: 0,
        unit: 'KG'
      },
      {
        id: 'brm-4',
        rawMaterialId: 'rm-004',
        rawMaterialCode: 'RM-004',
        rawMaterialName: 'Anti Block Agent',
        recipeQty: 1,
        requiredQty: 0.01,
        finalRequiredQty: 0.01,
        percentageOfBatch: 1,
        availableStock: 200,
        result: 'Sufficient',
        issuedQty: 0.01,
        balanceToIssue: 0,
        unit: 'KG'
      }
    ],
    materialIssues: [
      {
        id: 'iss-1',
        issueDate: '2026-10-10',
        rawMaterialId: 'rm-001',
        rawMaterialName: 'LLDPE Granules',
        rawMaterialCode: 'RM-001',
        issueQty: 0.9,
        unit: 'KG',
        issuedBy: 'Rajesh Sharma',
        issuedAt: '2026-10-10T10:00:00Z'
      }
    ],
    productionEntries: [],
    history: [
      {
        id: 'bhist-1',
        timestamp: '2026-10-10T09:30:00Z',
        action: 'Created Trial Batch',
        user: 'Rajesh Sharma',
        details: 'Trial Batch BT-001 (T1) created with trial formula copied from recipe V1.'
      },
      {
        id: 'bhist-2',
        timestamp: '2026-10-10T11:00:00Z',
        action: 'Trial Result Recorded',
        user: 'Rajesh Sharma',
        details: 'Result: Rejected. Whiteness is low.'
      }
    ],
    createdBy: 'Rajesh Sharma',
    createdAt: '2026-10-10T09:30:00Z',
    lastUpdated: '2026-10-10T11:00:00Z'
  },
  {
    id: 'batch-002',
    batchNo: 'BT-002',
    batchDate: '2026-10-11',
    batchType: 'Trial',
    trialVersion: 'T2',
    gradeId: 'gr-001',
    gradeCode: 'GR-001',
    gradeName: 'Film Grade – White',
    customerName: 'General Stock',
    requiredQuantity: 1,
    unit: 'KG',
    recipeVersion: 'Trial T1 (Adjusted)',
    status: 'Completed',
    producedQty: 0,
    totalWasteQty: 0,
    trialResult: 'Accepted',
    testRemarks: 'Excellent whiteness, density within 0.92 g/cm3, tensile elongation passed.',
    testedBy: 'Rajesh Sharma',
    resultDate: '2026-10-11',
    createdRecipeId: 'rec-001',
    rawMaterials: [
      {
        id: 'brm-21',
        rawMaterialId: 'rm-001',
        rawMaterialCode: 'RM-001',
        rawMaterialName: 'LLDPE Granules',
        recipeQty: 89,
        requiredQty: 0.89,
        finalRequiredQty: 0.89,
        percentageOfBatch: 89,
        availableStock: 5249.1,
        result: 'Sufficient',
        issuedQty: 0.89,
        balanceToIssue: 0,
        unit: 'KG'
      },
      {
        id: 'brm-22',
        rawMaterialId: 'rm-002',
        rawMaterialCode: 'RM-002',
        rawMaterialName: 'Masterbatch White',
        recipeQty: 6,
        requiredQty: 0.06,
        finalRequiredQty: 0.06,
        percentageOfBatch: 6,
        availableStock: 349.95,
        result: 'Sufficient',
        issuedQty: 0.06,
        balanceToIssue: 0,
        unit: 'KG'
      },
      {
        id: 'brm-23',
        rawMaterialId: 'rm-003',
        rawMaterialCode: 'RM-003',
        rawMaterialName: 'Calcium Carbonate',
        recipeQty: 4,
        requiredQty: 0.04,
        finalRequiredQty: 0.04,
        percentageOfBatch: 4,
        availableStock: 799.96,
        result: 'Sufficient',
        issuedQty: 0.04,
        balanceToIssue: 0,
        unit: 'KG'
      },
      {
        id: 'brm-24',
        rawMaterialId: 'rm-004',
        rawMaterialCode: 'RM-004',
        rawMaterialName: 'Anti Block Agent',
        recipeQty: 1,
        requiredQty: 0.01,
        finalRequiredQty: 0.01,
        percentageOfBatch: 1,
        availableStock: 199.99,
        result: 'Sufficient',
        issuedQty: 0.01,
        balanceToIssue: 0,
        unit: 'KG'
      }
    ],
    materialIssues: [
      {
        id: 'iss-2',
        issueDate: '2026-10-11',
        rawMaterialId: 'rm-001',
        rawMaterialName: 'LLDPE Granules',
        rawMaterialCode: 'RM-001',
        issueQty: 0.89,
        unit: 'KG',
        issuedBy: 'Rajesh Sharma',
        issuedAt: '2026-10-11T10:00:00Z'
      }
    ],
    productionEntries: [],
    history: [
      {
        id: 'bhist-21',
        timestamp: '2026-10-11T09:15:00Z',
        action: 'Created Trial Batch',
        user: 'Rajesh Sharma',
        details: 'Trial Batch BT-002 (T2) created from T1 with increased Masterbatch White (60g).'
      },
      {
        id: 'bhist-22',
        timestamp: '2026-10-11T11:45:00Z',
        action: 'Trial Result Recorded',
        user: 'Rajesh Sharma',
        details: 'Result: Accepted. Formula promoted to recipe draft.'
      }
    ],
    createdBy: 'Rajesh Sharma',
    createdAt: '2026-10-11T09:15:00Z',
    lastUpdated: '2026-10-11T11:45:00Z'
  },
  {
    id: 'batch-003',
    batchNo: 'BT-003',
    batchDate: '2026-10-14',
    batchType: 'Main',
    trialVersion: '–',
    gradeId: 'gr-001',
    gradeCode: 'GR-001',
    gradeName: 'Film Grade – White',
    customerId: 'cus-001',
    customerName: 'ABC Packaging Pvt. Ltd.',
    salesOrderId: 'so-001',
    salesOrderNo: 'SO-001',
    requiredQuantity: 5000,
    unit: 'KG',
    recipeId: 'rec-001',
    recipeVersion: 'REC-001 V2',
    status: 'Completed',
    producedQty: 4950,
    totalWasteQty: 50,
    actualWastePercent: 1.0,
    rawMaterials: [
      {
        id: 'brm-31',
        rawMaterialId: 'rm-001',
        rawMaterialCode: 'RM-001',
        rawMaterialName: 'LLDPE Granules',
        recipeQty: 89,
        requiredQty: 4450,
        finalRequiredQty: 4450,
        percentageOfBatch: 89,
        availableStock: 5800,
        result: 'Sufficient',
        issuedQty: 4450,
        balanceToIssue: 0,
        unit: 'KG'
      },
      {
        id: 'brm-32',
        rawMaterialId: 'rm-002',
        rawMaterialCode: 'RM-002',
        rawMaterialName: 'Masterbatch White',
        recipeQty: 6,
        requiredQty: 300,
        finalRequiredQty: 300,
        percentageOfBatch: 6,
        availableStock: 350,
        result: 'Sufficient',
        issuedQty: 300,
        balanceToIssue: 0,
        unit: 'KG'
      },
      {
        id: 'brm-33',
        rawMaterialId: 'rm-003',
        rawMaterialCode: 'RM-003',
        rawMaterialName: 'Calcium Carbonate',
        recipeQty: 4,
        requiredQty: 200,
        finalRequiredQty: 200,
        percentageOfBatch: 4,
        availableStock: 3300,
        result: 'Sufficient',
        issuedQty: 200,
        balanceToIssue: 0,
        unit: 'KG'
      },
      {
        id: 'brm-34',
        rawMaterialId: 'rm-004',
        rawMaterialCode: 'RM-004',
        rawMaterialName: 'Anti Block Agent',
        recipeQty: 1,
        requiredQty: 50,
        finalRequiredQty: 50,
        percentageOfBatch: 1,
        availableStock: 100,
        result: 'Sufficient',
        issuedQty: 50,
        balanceToIssue: 0,
        unit: 'KG'
      }
    ],
    materialIssues: [
      {
        id: 'iss-31',
        issueDate: '2026-10-14',
        rawMaterialId: 'rm-001',
        rawMaterialName: 'LLDPE Granules',
        rawMaterialCode: 'RM-001',
        issueQty: 4450,
        unit: 'KG',
        issuedBy: 'Rajesh Sharma',
        issuedAt: '2026-10-14T09:00:00Z'
      }
    ],
    productionEntries: [
      {
        id: 'prd-1',
        productionDate: '2026-10-14',
        producedQty: 4950,
        wasteQty: 50,
        wasteReason: 'Spillage / Loss in Process',
        remarks: 'Normal startup purge loss',
        recordedBy: 'Rajesh Sharma',
        recordedAt: '2026-10-14T17:00:00Z'
      }
    ],
    history: [
      {
        id: 'bhist-31',
        timestamp: '2026-10-14T08:30:00Z',
        action: 'Main Batch Planned',
        user: 'Rajesh Sharma',
        details: 'Planned 5,000 KG using recipe REC-001 V2 for ABC Packaging Pvt. Ltd. (SO-001).'
      },
      {
        id: 'bhist-32',
        timestamp: '2026-10-14T17:30:00Z',
        action: 'Completed Batch',
        user: 'Rajesh Sharma',
        details: 'Production finished: 4,950 KG good produced, 50 KG production waste (1%).'
      }
    ],
    createdBy: 'Rajesh Sharma',
    createdAt: '2026-10-14T08:30:00Z',
    lastUpdated: '2026-10-14T17:30:00Z'
  }
];

const INITIAL_GRADE_STOCK_LEDGER: GradeStockLedgerEntry[] = [
  {
    id: 'gsl-1',
    date: '2026-10-14',
    gradeId: 'gr-001',
    gradeCode: 'GR-001',
    gradeName: 'Film Grade – White',
    customerName: 'ABC Packaging Pvt. Ltd.',
    type: 'Production Entry',
    referenceNo: 'BT-003',
    qtyIn: 4950,
    qtyOut: 0,
    balanceAfter: 4950,
    unit: 'KG',
    user: 'Rajesh Sharma',
    timestamp: '2026-10-14T17:00:00Z'
  },
  {
    id: 'gsl-2',
    date: '2026-10-15',
    gradeId: 'gr-001',
    gradeCode: 'GR-001',
    gradeName: 'Film Grade – White',
    customerName: 'ABC Packaging Pvt. Ltd.',
    type: 'Dispatch',
    referenceNo: 'DSP-001',
    qtyIn: 0,
    qtyOut: 3000,
    balanceAfter: 1950,
    unit: 'KG',
    user: 'Rajesh Sharma',
    timestamp: '2026-10-15T11:00:00Z'
  },
  {
    id: 'gsl-3',
    date: '2026-10-16',
    gradeId: 'gr-001',
    gradeCode: 'GR-001',
    gradeName: 'Film Grade – White',
    customerName: 'ABC Packaging Pvt. Ltd.',
    type: 'Stock Waste',
    referenceNo: 'WST-001',
    qtyIn: 0,
    qtyOut: 20,
    balanceAfter: 1930,
    unit: 'KG',
    user: 'Rajesh Sharma',
    timestamp: '2026-10-16T14:00:00Z'
  },
  {
    id: 'gsl-4',
    date: '2026-10-12',
    gradeId: 'gr-001',
    gradeCode: 'GR-001',
    gradeName: 'Film Grade – White',
    customerName: 'General Stock',
    type: 'Production Entry',
    referenceNo: 'BT-000',
    qtyIn: 500,
    qtyOut: 0,
    balanceAfter: 500,
    unit: 'KG',
    user: 'Rajesh Sharma',
    timestamp: '2026-10-12T16:00:00Z'
  }
];

const INITIAL_WASTE_RECORDS: WasteRecord[] = [
  {
    id: 'wst-rec-1',
    wasteNo: 'WST-001',
    wasteDate: '2026-10-16',
    wasteType: 'Stock Waste',
    gradeId: 'gr-001',
    gradeCode: 'GR-001',
    gradeName: 'Film Grade – White',
    customerName: 'ABC Packaging Pvt. Ltd.',
    wasteQuantity: 20,
    unit: 'KG',
    wasteReason: 'Damaged in Storage',
    remarks: 'Water leakage in storage bay damaged bottom pallet',
    createdBy: 'Rajesh Sharma',
    createdAt: '2026-10-16T14:00:00Z'
  }
];

const INITIAL_DISPATCHES: DispatchRecord[] = [
  {
    id: 'dsp-001',
    dispatchNo: 'DSP-001',
    dispatchDate: '2026-10-15',
    customerId: 'cus-001',
    customerName: 'ABC Packaging Pvt. Ltd.',
    salesOrderId: 'so-001',
    salesOrderNo: 'SO-001',
    dispatchType: 'Partial Dispatch',
    deliveryAddress: 'Plot 42, GIDC Industrial Estate, Vatva, Ahmedabad, Gujarat',
    vehicleNo: 'GJ-01-XX-9821',
    driverName: 'Ramesh Patel',
    driverMobile: '9876543210',
    lrChallanNo: 'LR-2026-881',
    remarks: 'First partial consignment delivered',
    status: 'Dispatched',
    items: [
      {
        id: 'dspi-1',
        gradeId: 'gr-001',
        gradeCode: 'GR-001',
        gradeName: 'Film Grade – White',
        unit: 'KG',
        orderedQty: 5000,
        alreadyDispatchedQty: 0,
        pendingQty: 5000,
        customerStockAvailable: 4950,
        generalStockAvailable: 500,
        dispatchQty: 3000,
        takenFromCustomerStock: 3000,
        takenFromGeneralStock: 0
      }
    ],
    createdBy: 'Rajesh Sharma',
    createdAt: '2026-10-15T11:00:00Z',
    lastUpdated: '2026-10-15T11:00:00Z'
  }
];

const INITIAL_RECEIPTS: RawMaterialReceipt[] = [
  {
    id: 'rcpt-001',
    receiptNo: 'MR-001',
    receiptDate: '2026-10-11',
    supplierName: 'Reliance Industries Ltd.',
    supplierInvoiceNo: 'RIL/2026/8941',
    vehicleNo: 'GJ-06-AV-3129',
    storageLocation: 'WH-RM-Bay 1',
    remarks: 'Standard bulk supply received in sound condition with COA',
    status: 'Approved',
    items: [
      {
        id: 'rcpti-1',
        rawMaterialId: 'rm-001',
        rawMaterialCode: 'RM-001',
        rawMaterialName: 'LLDPE Granules',
        unitId: 'unit-kg',
        unit: 'KG',
        receivedQty: 5000,
        rejectedQty: 0,
        approvedQty: 5000,
        supplierLotNo: 'LOT-RIL-9921',
        remarks: 'Passed inspection with test certificate'
      }
    ],
    approvedBy: 'Suresh Kumar',
    approvedAt: '2026-10-11T10:30:00Z',
    createdBy: 'Suresh Kumar',
    createdAt: '2026-10-11T09:15:00Z',
    lastUpdated: '2026-10-11T10:30:00Z'
  }
];

const STORAGE_KEYS = {
  UNITS: 'jay_erp_units_v1',
  RM_CATEGORIES: 'jay_erp_rm_cat_v1',
  GRADE_CATEGORIES: 'jay_erp_gr_cat_v1',
  RAW_MATERIALS: 'jay_erp_raw_materials_v1',
  STOCK_LEDGER: 'jay_erp_stock_ledger_v1',
  RAW_MATERIAL_RECEIPTS: 'jay_erp_rm_receipts_v1',
  GRADES: 'jay_erp_grades_v1',
  RECIPES: 'jay_erp_recipes_v1',
  CUSTOMERS: 'jay_erp_customers_v1',
  SUPPLIERS: 'jay_erp_suppliers_v1',
  ENQUIRIES: 'jay_erp_enquiries_v1',
  SALES_ORDERS: 'jay_erp_sales_orders_v1',
  BATCHES: 'jay_erp_batches_v1',
  GRADE_STOCK_LEDGER: 'jay_erp_grade_stock_ledger_v1',
  WASTE_RECORDS: 'jay_erp_waste_records_v1',
  WASTE_REASONS: 'jay_erp_waste_reasons_v1',
  STORAGE_LOCATIONS: 'jay_erp_storage_locations_v1',
  DISPATCHES: 'jay_erp_dispatches_v1',
  AUDIT_LOGS: 'jay_erp_audit_logs_v1',
  ACTIVE_ROLE: 'jay_erp_active_role_v1',
  USERS: 'jay_erp_users_v1',
  CURRENT_USER_SESSION: 'jay_erp_current_user_session_v1',
  IS_FLUSHED: 'jay_erp_is_flushed_v1'
};

export class StorageService {
  static isFlushed(): boolean {
    try {
      return localStorage.getItem(STORAGE_KEYS.IS_FLUSHED) === 'true';
    } catch {
      return false;
    }
  }

  static markFlushed(flushed: boolean): void {
    try {
      if (flushed) {
        localStorage.setItem(STORAGE_KEYS.IS_FLUSHED, 'true');
      } else {
        localStorage.removeItem(STORAGE_KEYS.IS_FLUSHED);
      }
    } catch (e) {
      console.error('Failed to set flush state in localStorage', e);
    }
  }

  private static load<T>(key: string, defaultValue: T): T {
    try {
      const data = localStorage.getItem(key);
      if (data !== null) {
        return JSON.parse(data);
      }
      if (this.isFlushed() && Array.isArray(defaultValue)) {
        return [] as unknown as T;
      }
    } catch (e) {
      console.warn(`Failed to read from localStorage: ${key}`, e);
    }
    return defaultValue;
  }

  private static save<T>(key: string, value: T): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      console.error(`Failed to write to localStorage: ${key}`, e);
    }
  }

  static getUnits(): UnitOfMeasurement[] {
    return this.load<UnitOfMeasurement[]>(STORAGE_KEYS.UNITS, INITIAL_UNITS);
  }

  static saveUnits(units: UnitOfMeasurement[]): void {
    this.save(STORAGE_KEYS.UNITS, units);
  }

  static getRmCategories(): RawMaterialCategory[] {
    return this.load<RawMaterialCategory[]>(STORAGE_KEYS.RM_CATEGORIES, INITIAL_RM_CATEGORIES);
  }

  static saveRmCategories(categories: RawMaterialCategory[]): void {
    this.save(STORAGE_KEYS.RM_CATEGORIES, categories);
  }

  static getGradeCategories(): GradeCategory[] {
    return this.load<GradeCategory[]>(STORAGE_KEYS.GRADE_CATEGORIES, INITIAL_GRADE_CATEGORIES);
  }

  static saveGradeCategories(categories: GradeCategory[]): void {
    this.save(STORAGE_KEYS.GRADE_CATEGORIES, categories);
  }

  static getRawMaterials(): RawMaterial[] {
    return this.load<RawMaterial[]>(STORAGE_KEYS.RAW_MATERIALS, INITIAL_RAW_MATERIALS);
  }

  static saveRawMaterials(materials: RawMaterial[]): void {
    this.save(STORAGE_KEYS.RAW_MATERIALS, materials);
  }

  static getStockLedger(): StockLedgerEntry[] {
    return this.load<StockLedgerEntry[]>(STORAGE_KEYS.STOCK_LEDGER, INITIAL_STOCK_LEDGER);
  }

  static saveStockLedger(entries: StockLedgerEntry[]): void {
    this.save(STORAGE_KEYS.STOCK_LEDGER, entries);
  }

  static getRawMaterialReceipts(): RawMaterialReceipt[] {
    return this.load<RawMaterialReceipt[]>(STORAGE_KEYS.RAW_MATERIAL_RECEIPTS, INITIAL_RECEIPTS);
  }

  static saveRawMaterialReceipts(receipts: RawMaterialReceipt[]): void {
    this.save(STORAGE_KEYS.RAW_MATERIAL_RECEIPTS, receipts);
  }

  static getGrades(): Grade[] {
    return this.load<Grade[]>(STORAGE_KEYS.GRADES, INITIAL_GRADES);
  }

  static saveGrades(grades: Grade[]): void {
    this.save(STORAGE_KEYS.GRADES, grades);
  }

  static getRecipes(): GradeRecipe[] {
    return this.load<GradeRecipe[]>(STORAGE_KEYS.RECIPES, INITIAL_RECIPES);
  }

  static saveRecipes(recipes: GradeRecipe[]): void {
    this.save(STORAGE_KEYS.RECIPES, recipes);
  }

  static getCustomers(): Customer[] {
    return this.load<Customer[]>(STORAGE_KEYS.CUSTOMERS, INITIAL_CUSTOMERS);
  }

  static saveCustomers(customers: Customer[]): void {
    this.save(STORAGE_KEYS.CUSTOMERS, customers);
  }

  static getSuppliers(): Supplier[] {
    return this.load<Supplier[]>(STORAGE_KEYS.SUPPLIERS, INITIAL_SUPPLIERS);
  }

  static saveSuppliers(suppliers: Supplier[]): void {
    this.save(STORAGE_KEYS.SUPPLIERS, suppliers);
  }

  static getEnquiries(): Enquiry[] {
    return this.load<Enquiry[]>(STORAGE_KEYS.ENQUIRIES, INITIAL_ENQUIRIES);
  }

  static saveEnquiries(enquiries: Enquiry[]): void {
    this.save(STORAGE_KEYS.ENQUIRIES, enquiries);
  }

  static getSalesOrders(): SalesOrder[] {
    return this.load<SalesOrder[]>(STORAGE_KEYS.SALES_ORDERS, INITIAL_SALES_ORDERS);
  }

  static saveSalesOrders(orders: SalesOrder[]): void {
    this.save(STORAGE_KEYS.SALES_ORDERS, orders);
  }

  static getAuditLogs(): AuditLog[] {
    return this.load<AuditLog[]>(STORAGE_KEYS.AUDIT_LOGS, INITIAL_AUDIT_LOGS);
  }

  static saveAuditLogs(logs: AuditLog[]): void {
    this.save(STORAGE_KEYS.AUDIT_LOGS, logs);
  }

  static getActiveRole(): UserRole {
    return this.load<UserRole>(STORAGE_KEYS.ACTIVE_ROLE, 'Admin');
  }

  static saveActiveRole(role: UserRole): void {
    this.save(STORAGE_KEYS.ACTIVE_ROLE, role);
  }

  static getBatches(): BatchWorkOrder[] {
    return this.load<BatchWorkOrder[]>(STORAGE_KEYS.BATCHES, INITIAL_BATCHES);
  }

  static saveBatches(batches: BatchWorkOrder[]): void {
    this.save(STORAGE_KEYS.BATCHES, batches);
  }

  static getGradeStockLedger(): GradeStockLedgerEntry[] {
    return this.load<GradeStockLedgerEntry[]>(STORAGE_KEYS.GRADE_STOCK_LEDGER, INITIAL_GRADE_STOCK_LEDGER);
  }

  static saveGradeStockLedger(ledger: GradeStockLedgerEntry[]): void {
    this.save(STORAGE_KEYS.GRADE_STOCK_LEDGER, ledger);
  }

  static getWasteRecords(): WasteRecord[] {
    return this.load<WasteRecord[]>(STORAGE_KEYS.WASTE_RECORDS, INITIAL_WASTE_RECORDS);
  }

  static saveWasteRecords(records: WasteRecord[]): void {
    this.save(STORAGE_KEYS.WASTE_RECORDS, records);
  }

  static getWasteReasons(): WasteReasonMasterItem[] {
    return this.load<WasteReasonMasterItem[]>(STORAGE_KEYS.WASTE_REASONS, INITIAL_WASTE_REASONS);
  }

  static saveWasteReasons(reasons: WasteReasonMasterItem[]): void {
    this.save(STORAGE_KEYS.WASTE_REASONS, reasons);
  }

  static getStorageLocations(): StorageLocation[] {
    return this.load<StorageLocation[]>(STORAGE_KEYS.STORAGE_LOCATIONS, INITIAL_STORAGE_LOCATIONS);
  }

  static saveStorageLocations(locations: StorageLocation[]): void {
    this.save(STORAGE_KEYS.STORAGE_LOCATIONS, locations);
  }

  static getDispatches(): DispatchRecord[] {
    return this.load<DispatchRecord[]>(STORAGE_KEYS.DISPATCHES, INITIAL_DISPATCHES);
  }

  static saveDispatches(dispatches: DispatchRecord[]): void {
    this.save(STORAGE_KEYS.DISPATCHES, dispatches);
  }

  static getSessionUser(): User | null {
    return this.load<User | null>(STORAGE_KEYS.CURRENT_USER_SESSION, null);
  }

  static saveSessionUser(user: User): void {
    // Never keep the password in the browser
    const { password: _password, ...safeUser } = user;
    this.save(STORAGE_KEYS.CURRENT_USER_SESSION, safeUser);
  }

  static clearSessionUser(): void {
    try {
      localStorage.removeItem(STORAGE_KEYS.CURRENT_USER_SESSION);
    } catch (e) {
      console.error('Failed to clear session user', e);
    }
  }

  static resetDatabase(): void {
    this.markFlushed(false);
    localStorage.removeItem(STORAGE_KEYS.UNITS);
    localStorage.removeItem(STORAGE_KEYS.RM_CATEGORIES);
    localStorage.removeItem(STORAGE_KEYS.GRADE_CATEGORIES);
    localStorage.removeItem(STORAGE_KEYS.RAW_MATERIALS);
    localStorage.removeItem(STORAGE_KEYS.STOCK_LEDGER);
    localStorage.removeItem(STORAGE_KEYS.RAW_MATERIAL_RECEIPTS);
    localStorage.removeItem(STORAGE_KEYS.GRADES);
    localStorage.removeItem(STORAGE_KEYS.RECIPES);
    localStorage.removeItem(STORAGE_KEYS.CUSTOMERS);
    localStorage.removeItem(STORAGE_KEYS.SUPPLIERS);
    localStorage.removeItem(STORAGE_KEYS.ENQUIRIES);
    localStorage.removeItem(STORAGE_KEYS.SALES_ORDERS);
    localStorage.removeItem(STORAGE_KEYS.BATCHES);
    localStorage.removeItem(STORAGE_KEYS.GRADE_STOCK_LEDGER);
    localStorage.removeItem(STORAGE_KEYS.WASTE_RECORDS);
    localStorage.removeItem(STORAGE_KEYS.WASTE_REASONS);
    localStorage.removeItem(STORAGE_KEYS.STORAGE_LOCATIONS);
    localStorage.removeItem(STORAGE_KEYS.DISPATCHES);
    localStorage.removeItem(STORAGE_KEYS.AUDIT_LOGS);
  }

  static flushAllData(): void {
    this.markFlushed(true);
    this.save(STORAGE_KEYS.RAW_MATERIALS, []);
    this.save(STORAGE_KEYS.STOCK_LEDGER, []);
    this.save(STORAGE_KEYS.RAW_MATERIAL_RECEIPTS, []);
    this.save(STORAGE_KEYS.GRADES, []);
    this.save(STORAGE_KEYS.RECIPES, []);
    this.save(STORAGE_KEYS.CUSTOMERS, []);
    this.save(STORAGE_KEYS.SUPPLIERS, []);
    this.save(STORAGE_KEYS.ENQUIRIES, []);
    this.save(STORAGE_KEYS.SALES_ORDERS, []);
    this.save(STORAGE_KEYS.BATCHES, []);
    this.save(STORAGE_KEYS.GRADE_STOCK_LEDGER, []);
    this.save(STORAGE_KEYS.WASTE_RECORDS, []);
    this.save(STORAGE_KEYS.DISPATCHES, []);
    this.save(STORAGE_KEYS.AUDIT_LOGS, []);
    this.save(STORAGE_KEYS.UNITS, []);
    this.save(STORAGE_KEYS.RM_CATEGORIES, []);
    this.save(STORAGE_KEYS.GRADE_CATEGORIES, []);
    this.save(STORAGE_KEYS.WASTE_REASONS, []);
    this.save(STORAGE_KEYS.STORAGE_LOCATIONS, []);
  }
}

