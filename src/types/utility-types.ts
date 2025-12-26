/**
 * Utility Types
 * Reusable TypeScript utility types for better type safety across the application
 */

/**
 * Make specific properties required in a type
 * @example
 * type User = { id?: string; name?: string; email?: string };
 * type RequiredUser = RequireProperties<User, "id" | "email">;
 * // Result: { id: string; name?: string; email: string }
 */
export type RequireProperties<T, K extends keyof T> = Omit<T, K> & Required<Pick<T, K>>;

/**
 * Make specific properties optional in a type
 * @example
 * type User = { id: string; name: string; email: string };
 * type PartialUser = OptionalProperties<User, "name" | "email">;
 * // Result: { id: string; name?: string; email?: string }
 */
export type OptionalProperties<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

/**
 * Exclude null and undefined from a type
 * @example
 * type MaybeString = string | null | undefined;
 * type DefiniteString = NonNullable<MaybeString>;
 * // Result: string
 */
export type NonNullableFields<T> = {
  [P in keyof T]: NonNullable<T[P]>;
};

/**
 * Make all properties and nested properties readonly
 * @example
 * type User = { profile: { name: string } };
 * type ReadonlyUser = DeepReadonly<User>;
 * // Result: { readonly profile: { readonly name: string } }
 */
export type DeepReadonly<T> = {
  readonly [P in keyof T]: T[P] extends object ? DeepReadonly<T[P]> : T[P];
};

/**
 * Make all properties and nested properties partial
 * @example
 * type User = { profile: { name: string } };
 * type PartialUser = DeepPartial<User>;
 * // Result: { profile?: { name?: string } }
 */
export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P];
};

/**
 * Extract keys of a type that have specific value type
 * @example
 * type User = { id: string; age: number; name: string };
 * type StringKeys = KeysOfType<User, string>;
 * // Result: "id" | "name"
 */
export type KeysOfType<T, V> = {
  [K in keyof T]: T[K] extends V ? K : never;
}[keyof T];

/**
 * Create a type that requires at least one of the properties
 * @example
 * type User = { id?: string; email?: string; username?: string };
 * type RequireOne = AtLeastOne<User, "email" | "username">;
 * // Requires at least email OR username to be present
 */
export type AtLeastOne<T, Keys extends keyof T = keyof T> = Partial<T> &
  {
    [K in Keys]: Required<Pick<T, K>> & Partial<Omit<T, K>>;
  }[Keys];

/**
 * Create a type that requires exactly one of the properties
 * @example
 * type SearchParams = { id?: string; email?: string; username?: string };
 * type ExactlyOne = ExactlyOne<SearchParams>;
 * // Only one property can be present at a time
 */
export type ExactlyOne<T, Keys extends keyof T = keyof T> = {
  [K in Keys]: Required<Pick<T, K>> & Partial<Record<Exclude<Keys, K>, never>>;
}[Keys];

/**
 * Unwrap Promise type
 * @example
 * type AsyncUser = Promise<{ id: string; name: string }>;
 * type User = Awaited<AsyncUser>;
 * // Result: { id: string; name: string }
 */
export type Awaited<T> = T extends Promise<infer U> ? U : T;

/**
 * Extract function parameters as tuple
 * @example
 * type Fn = (a: string, b: number) => void;
 * type Params = Parameters<Fn>;
 * // Result: [string, number]
 */
// Note: Parameters is already a built-in TypeScript utility type

/**
 * Extract function return type
 * @example
 * type Fn = () => { id: string; name: string };
 * type Result = ReturnType<Fn>;
 * // Result: { id: string; name: string }
 */
// Note: ReturnType is already a built-in TypeScript utility type

/**
 * Type-safe object keys
 * Better than Object.keys() which returns string[]
 */
export function typedKeys<T extends object>(obj: T): Array<keyof T> {
  return Object.keys(obj) as Array<keyof T>;
}

/**
 * Type-safe object entries
 * Better than Object.entries() which loses type information
 */
export function typedEntries<T extends object>(obj: T): Array<[keyof T, T[keyof T]]> {
  return Object.entries(obj) as Array<[keyof T, T[keyof T]]>;
}

/**
 * Type-safe object fromEntries
 * Better than Object.fromEntries() which loses type information
 */
export function typedFromEntries<K extends string | number | symbol, V>(
  entries: Array<[K, V]>
): Record<K, V> {
  return Object.fromEntries(entries) as Record<K, V>;
}

/**
 * Branded types for type safety
 * Prevents accidental mixing of similar primitive types
 *
 * @example
 * type UserId = Brand<string, "UserId">;
 * type Email = Brand<string, "Email">;
 *
 * function getUser(id: UserId) { ... }
 * const userId: UserId = "123" as UserId;
 * const email: Email = "test@example.com" as Email;
 *
 * getUser(userId); // OK
 * getUser(email); // Type error - Email is not assignable to UserId
 */
export type Brand<T, B> = T & { __brand: B };

/**
 * Ensures a value is of a specific type at compile time
 * Useful for type assertions in tests or validators
 *
 * @example
 * const user = { id: "123", name: "John" };
 * const validated = assertType<User>(user); // Compile-time check
 */
export function assertType<T>(value: T): T {
  return value;
}
