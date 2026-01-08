/**
 * Fahrschule Factory
 * Factory functions for creating driving school test data
 */

/**
 * Fahrschule data interface
 */
export interface FahrschuleData {
  id: string;
  name: string;
  email: string;
  phone?: string;
  address: string;
  city: string;
  zip_code: string;
  country: string;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

/**
 * Create fahrschule test data
 */
export const createFahrschuleData = (overrides: Partial<FahrschuleData> = {}): FahrschuleData => {
  const now = new Date();
  const uniqueId = Date.now();

  return {
    id: `fahrschule-${uniqueId}`,
    name: "Test Fahrschule",
    email: `fahrschule-${uniqueId}@example.com`,
    phone: "+49301234567",
    address: "Fahrschulstraße 1",
    city: "Berlin",
    zip_code: "10115",
    country: "DE",
    is_active: true,
    created_at: now,
    updated_at: now,
    ...overrides,
  };
};

/**
 * Class (license class) data
 */
export interface ClassData {
  id: string;
  name: string;
  license_type: string;
  fahrschule_id: string;
  description?: string;
  price_per_lesson: number;
  is_active: boolean;
}

/**
 * Create class test data
 */
export const createClassData = (overrides: Partial<ClassData> = {}): ClassData => ({
  id: `class-${Date.now()}`,
  name: "Klasse B",
  license_type: "B",
  fahrschule_id: "test-fahrschule-id",
  description: "Standard car license",
  price_per_lesson: 50,
  is_active: true,
  ...overrides,
});

/**
 * Create multiple classes
 */
export const createClassList = (): ClassData[] => [
  createClassData({ id: "class-b", name: "Klasse B", license_type: "B" }),
  createClassData({ id: "class-b197", name: "Klasse B197", license_type: "B197", price_per_lesson: 55 }),
  createClassData({ id: "class-a", name: "Klasse A", license_type: "A", price_per_lesson: 60 }),
  createClassData({ id: "class-a1", name: "Klasse A1", license_type: "A1", price_per_lesson: 55 }),
  createClassData({ id: "class-a2", name: "Klasse A2", license_type: "A2", price_per_lesson: 55 }),
];

/**
 * Vehicle data
 */
export interface VehicleData {
  id: string;
  fahrschule_id: string;
  make: string;
  model: string;
  license_plate: string;
  license_types: string[];
  is_active: boolean;
}

/**
 * Create vehicle test data
 */
export const createVehicleData = (overrides: Partial<VehicleData> = {}): VehicleData => ({
  id: `vehicle-${Date.now()}`,
  fahrschule_id: "test-fahrschule-id",
  make: "Volkswagen",
  model: "Golf",
  license_plate: "B-FS 123",
  license_types: ["B", "B197"],
  is_active: true,
  ...overrides,
});

/**
 * Price list data
 */
export interface PriceListData {
  id: string;
  fahrschule_id: string;
  class_id: string;
  lesson_type: string;
  price: number;
  duration_minutes: number;
  is_active: boolean;
}

/**
 * Create price list entry
 */
export const createPriceListData = (overrides: Partial<PriceListData> = {}): PriceListData => ({
  id: `price-${Date.now()}`,
  fahrschule_id: "test-fahrschule-id",
  class_id: "class-b",
  lesson_type: "NORMAL",
  price: 50,
  duration_minutes: 45,
  is_active: true,
  ...overrides,
});

/**
 * Create complete price list for a class
 */
export const createCompletePriceList = (classId: string): PriceListData[] => [
  createPriceListData({ id: `price-normal-${classId}`, class_id: classId, lesson_type: "NORMAL", price: 50 }),
  createPriceListData({ id: `price-highway-${classId}`, class_id: classId, lesson_type: "AUTOBAHNFAHRT", price: 90, duration_minutes: 90 }),
  createPriceListData({ id: `price-overland-${classId}`, class_id: classId, lesson_type: "UEBERLANDFAHRT", price: 90, duration_minutes: 90 }),
  createPriceListData({ id: `price-night-${classId}`, class_id: classId, lesson_type: "NACHTFAHRT", price: 80, duration_minutes: 60 }),
  createPriceListData({ id: `price-exam-${classId}`, class_id: classId, lesson_type: "PRUEFUNG", price: 150, duration_minutes: 90 }),
];

/**
 * Branch data
 */
export interface BranchData {
  id: string;
  fahrschule_id: string;
  name: string;
  address: string;
  city: string;
  zip_code: string;
  phone?: string;
  is_main: boolean;
  is_active: boolean;
}

/**
 * Create branch test data
 */
export const createBranchData = (overrides: Partial<BranchData> = {}): BranchData => ({
  id: `branch-${Date.now()}`,
  fahrschule_id: "test-fahrschule-id",
  name: "Hauptfiliale",
  address: "Hauptstraße 1",
  city: "Berlin",
  zip_code: "10115",
  phone: "+49301234567",
  is_main: true,
  is_active: true,
  ...overrides,
});
